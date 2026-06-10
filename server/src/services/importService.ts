import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Prisma } from "@prisma/client";
import * as XLSX from "xlsx";

import { prisma } from "../lib/prisma.js";

const UPLOAD_STORAGE_DIR = process.env.UPLOAD_STORAGE_DIR ?? "/app/var/uploads";

export type ImportMapping = {
  wellName: string;          // column letter (e.g. "A") or header text
  sampleDate: string;        // column letter or header text
  elevation?: string;        // column letter or header text
  analytes: Record<string, string>; // internal key -> column letter or header
  dataStartRow?: number;     // 0-indexed row where data begins (default: auto-detect)
  sheetName?: string;        // specific sheet to parse (default: first sheet)
};

// ── helpers ──────────────────────────────────────────────────────────

function isValidDate(value: unknown): boolean {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "string") {
    const d = new Date(value);
    return !Number.isNaN(d.getTime());
  }
  if (typeof value === "number") {
    return value > 0 && value < 2958466;
  }
  return false;
}

function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") {
    // Excel serial date → JS Date
    const epoch = new Date(Date.UTC(1899, 11, 30));
    return new Date(epoch.getTime() + value * 86_400_000);
  }
  return new Date(String(value));
}

function toFloat(value: unknown): number {
  if (typeof value === "number") return value;
  if (value == null) return 0;
  const text = String(value).trim().replace(/^</, "").replace(/,/g, "").split(/\s/)[0];
  if (!text || text === "-" || text === "--") return 0;
  const n = Number(text);
  return Number.isNaN(n) ? 0 : n;
}

// ── create ───────────────────────────────────────────────────────────

export async function createImportJob(
  projectId: string,
  organizationId: string,
  sourceDocumentId: string,
  mapping: ImportMapping,
) {
  return prisma.importJob.create({
    data: {
      projectId,
      organizationId,
      sourceDocumentId,
      sourceType: "FILE_UPLOAD",
      importKind: "monitoring_data",
      status: "PENDING",
      summary: { mapping } as unknown as Prisma.InputJsonValue,
    },
  });
}

// ── execute ──────────────────────────────────────────────────────────

export async function executeImport(jobId: string) {
  const job = await prisma.importJob.findUniqueOrThrow({
    where: { id: jobId },
    include: { sourceDocument: true, project: true },
  });

  await prisma.importJob.update({
    where: { id: jobId },
    data: { status: "RUNNING" },
  });

  const errors: string[] = [];

  try {
    // ── 1. Read source file ──────────────────────────────────────
    const doc = job.sourceDocument;
    if (!doc) throw new Error("ImportJob has no linked SourceDocument");

    const filePath = doc.originalPath ?? path.join(UPLOAD_STORAGE_DIR, doc.storageKey);
    const buffer = await readFile(filePath);

    // ── 2. Parse workbook ────────────────────────────────────────
    const workbook = XLSX.read(buffer, { type: "buffer" });

    // ── 3. Recover mapping from job summary ──────────────────────
    const summary = job.summary as Record<string, unknown> | null;
    const mapping = (summary?.mapping ?? summary) as ImportMapping;
    if (!mapping?.wellName || !mapping?.sampleDate) {
      throw new Error("Import mapping is missing wellName or sampleDate");
    }

    const sheetName = mapping.sheetName ?? workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) throw new Error(`Sheet "${sheetName}" not found`);

    // Parse as column-letter-keyed objects (A, B, C, ...)
    // This avoids all header-parsing ambiguity.
    const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(
      sheet,
      { header: "A", defval: null },
    );
    if (rows.length === 0) throw new Error("Sheet is empty");

    // Skip header rows
    const dataStartRow = mapping.dataStartRow ?? 0;
    const dataRows = rows.slice(dataStartRow);

    const analyteKeys = Object.entries(mapping.analytes ?? {});

    // ── 4. Build well lookup (name → id) ─────────────────────────
    const projectId = job.projectId;
    if (!projectId) throw new Error("ImportJob has no linked project");

    const wells = await prisma.well.findMany({
      where: { projectId },
      select: { id: true, name: true },
    });
    const wellByName = new Map(wells.map((w) => [w.name, w.id]));

    // ── 5. Process rows (with fill-down for well names) ──────────
    let samplesCreated = 0;
    let samplesUpdated = 0;
    let rowsSkipped = 0;
    const wellsProcessed = new Set<string>();

    let currentWellName: string | null = null;

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      const rowLabel = `row ${dataStartRow + i + 1}`; // 1-indexed for user display

      // Well name (with fill-down: if empty, use last non-empty)
      const rawWellName = row[mapping.wellName];
      if (rawWellName != null && String(rawWellName).trim() !== "") {
        currentWellName = String(rawWellName).trim();
      }
      if (!currentWellName) {
        continue; // no well context yet
      }

      // Sample date (required per row)
      const rawDate = row[mapping.sampleDate];
      if (rawDate == null || String(rawDate).trim() === "") {
        continue; // blank date, skip silently (often a sub-header or spacer row)
      }
      if (!isValidDate(rawDate)) {
        errors.push(`${rowLabel}: invalid date "${rawDate}"`);
        rowsSkipped++;
        continue;
      }
      const sampleDate = toDate(rawDate);

      // Well lookup
      const wellId = wellByName.get(currentWellName);
      if (!wellId) {
        errors.push(`${rowLabel}: well "${currentWellName}" not found in project`);
        rowsSkipped++;
        continue;
      }

      // Elevation
      const elev = mapping.elevation
        ? toFloat(row[mapping.elevation])
        : 0;

      // Analytes
      const analyteValues: Record<string, number> = {};
      for (const [key, column] of analyteKeys) {
        analyteValues[key] = toFloat(row[column]);
      }

      // Upsert: if a sample already exists for this well+date, update it
      const dayStart = new Date(sampleDate.toISOString().split("T")[0]);
      const dayEnd = new Date(dayStart.getTime() + 86_400_000);

      const existing = await prisma.sampleEvent.findFirst({
        where: {
          wellId,
          sampleDate: { gte: dayStart, lt: dayEnd },
        },
      });

      if (existing) {
        await prisma.sampleEvent.update({
          where: { id: existing.id },
          data: {
            elev,
            benzene: analyteValues.benzene ?? existing.benzene,
            mtbe: analyteValues.mtbe ?? existing.mtbe,
            toluene: analyteValues.toluene ?? existing.toluene,
            xylene: analyteValues.xylene ?? existing.xylene,
            nitrate: analyteValues.nitrate ?? existing.nitrate,
            pce: analyteValues.pce ?? existing.pce,
            tphG: analyteValues.tph_g ?? existing.tphG,
            sourceDocumentId: doc.id,
            importJobId: jobId,
          },
        });
        samplesUpdated++;
      } else {
        await prisma.sampleEvent.create({
          data: {
            wellId,
            sampleDate,
            elev,
            benzene: analyteValues.benzene ?? 0,
            mtbe: analyteValues.mtbe ?? 0,
            toluene: analyteValues.toluene ?? 0,
            xylene: analyteValues.xylene ?? 0,
            nitrate: analyteValues.nitrate ?? 0,
            pce: analyteValues.pce ?? 0,
            tphG: analyteValues.tph_g ?? 0,
            sourceDocumentId: doc.id,
            importJobId: jobId,
          },
        });
        samplesCreated++;
      }

      wellsProcessed.add(currentWellName);
    }

    // ── 6. Auto-discover monitoring events for newly imported data ─
    await discoverMonitoringEventsForProject(projectId, job.organizationId);

    // ── 7. Mark complete ─────────────────────────────────────────
    await prisma.importJob.update({
      where: { id: jobId },
      data: {
        status: "COMPLETE",
        completedAt: new Date(),
        summary: {
          mapping,
          wellsProcessed: wellsProcessed.size,
          samplesCreated,
          samplesUpdated,
          rowsSkipped,
          totalRows: dataRows.length,
          errors,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.importJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
        summary: { errors } as unknown as Prisma.InputJsonValue,
      },
    });
    throw error;
  }
}

// ── monitoring event discovery (inline, avoids circular import) ──────

async function discoverMonitoringEventsForProject(
  projectId: string,
  organizationId: string,
) {
  const orphanSamples = await prisma.sampleEvent.findMany({
    where: {
      well: { projectId },
      monitoringEventId: null,
    },
    orderBy: { sampleDate: "asc" },
  });

  if (orphanSamples.length === 0) return;

  const groups = new Map<string, string[]>();
  for (const s of orphanSamples) {
    const dateStr = s.sampleDate.toISOString().split("T")[0];
    if (!groups.has(dateStr)) groups.set(dateStr, []);
    groups.get(dateStr)!.push(s.id);
  }

  for (const [dateStr, ids] of groups) {
    const existing = await prisma.monitoringEvent.findFirst({
      where: {
        projectId,
        eventDate: new Date(dateStr),
      },
    });

    if (existing) {
      await prisma.sampleEvent.updateMany({
        where: { id: { in: ids } },
        data: { monitoringEventId: existing.id },
      });
    } else {
      const event = await prisma.monitoringEvent.create({
        data: {
          projectId,
          organizationId,
          name: `Monitoring Event ${dateStr}`,
          eventDate: new Date(dateStr),
        },
      });
      await prisma.sampleEvent.updateMany({
        where: { id: { in: ids } },
        data: { monitoringEventId: event.id },
      });
    }
  }
}
