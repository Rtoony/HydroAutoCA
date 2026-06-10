import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { prisma } from "../lib/prisma.js";
import type { Prisma } from "@prisma/client";
import { env } from "../config/env.js";

const execFileAsync = promisify(execFile);

const WORKER_VERSION = "hydroexport-0.2.0";
const PYTHON_BIN = env.PYTHON_BIN;
const WORKER_MODULE = "hydroexport";
const WORKER_CWD = env.WORKER_CWD;
const EXPORT_STORAGE_DIR = env.EXPORT_STORAGE_DIR;

export async function createChartSpec(
  projectId: string,
  organizationId: string,
  input: {
    name: string;
    monitoringEventId?: string;
    wellIds: string[];
    analytes: string[];
    startDate?: string;
    endDate?: string;
    sheetSize?: string;
    layerConfig?: Prisma.InputJsonValue;
  },
) {
  // Verify project belongs to org
  await prisma.project.findFirstOrThrow({
    where: { id: projectId, organizationId },
  });

  return prisma.chartSpec.create({
    data: {
      projectId,
      organizationId,
      name: input.name,
      monitoringEventId: input.monitoringEventId || null,
      wellIds: input.wellIds,
      analytes: input.analytes,
      startDate: input.startDate ? new Date(input.startDate) : null,
      endDate: input.endDate ? new Date(input.endDate) : null,
      sheetSize: input.sheetSize || "TABLOID_LANDSCAPE",
      layerConfig: input.layerConfig || {
        showPoints: true,
        showLines: true,
        showGrid: true,
        showLegend: true,
        logScale: false,
      },
    },
  });
}

export async function listChartSpecs(projectId: string, organizationId: string) {
  return prisma.chartSpec.findMany({
    where: { projectId, organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      monitoringEvent: true,
    },
  });
}

export async function getChartSpec(chartSpecId: string, organizationId: string) {
  return prisma.chartSpec.findFirstOrThrow({
    where: { id: chartSpecId, organizationId },
    include: {
      monitoringEvent: true,
    },
  });
}

export async function updateChartSpec(
  chartSpecId: string,
  organizationId: string,
  input: {
    name?: string;
    monitoringEventId?: string;
    wellIds?: string[];
    analytes?: string[];
    startDate?: string;
    endDate?: string;
    sheetSize?: string;
    layerConfig?: Prisma.InputJsonValue;
  },
) {
  await prisma.chartSpec.findFirstOrThrow({
    where: { id: chartSpecId, organizationId },
  });

  return prisma.chartSpec.update({
    where: { id: chartSpecId },
    data: {
      name: input.name,
      monitoringEventId: input.monitoringEventId,
      wellIds: input.wellIds,
      analytes: input.analytes,
      startDate: input.startDate ? new Date(input.startDate) : undefined,
      endDate: input.endDate ? new Date(input.endDate) : undefined,
      sheetSize: input.sheetSize,
      layerConfig: input.layerConfig || undefined,
    },
  });
}

export async function deleteChartSpec(chartSpecId: string, organizationId: string) {
  await prisma.chartSpec.findFirstOrThrow({
    where: { id: chartSpecId, organizationId },
  });

  return prisma.chartSpec.delete({
    where: { id: chartSpecId },
  });
}

export async function createChartJob(
  chartSpecId: string,
  organizationId: string,
) {
  const spec = await prisma.chartSpec.findFirstOrThrow({
    where: { id: chartSpecId, organizationId },
  });

  const job = await prisma.exportJob.create({
    data: {
      chartSpecId,
      organizationId,
      format: "CHART",
      specSnapshot: spec as unknown as Prisma.InputJsonValue,
      workerVersion: WORKER_VERSION,
    },
  });

  executeChartJob(job.id).catch((error) => {
    console.error(`Chart job ${job.id} failed:`, error);
  });

  return job;
}

export async function executeChartJob(jobId: string) {
  const job = await prisma.exportJob.update({
    where: { id: jobId },
    data: { status: "RUNNING", startedAt: new Date() },
    include: { chartSpec: true },
  });

  const spec = job.chartSpec;
  if (!spec) throw new Error("Chart spec not found for job");

  const dataSnapshotAt = new Date();
  const outputDir = path.join(EXPORT_STORAGE_DIR, jobId);

  // Fetch organization branding for the worker
  const organization = await prisma.organization.findUnique({
    where: { id: job.organizationId },
    select: { branding: true },
  });

  try {
    const args = [
      "-m", WORKER_MODULE,
      "--project-id", spec.projectId,
      "--format", "chart",
      "--output-dir", outputDir,
      "--job-id", jobId,
    ];

    const workerEnv: Record<string, string> = {
      ...process.env,
      HYDROAUTOCA_DATABASE_URL: env.DATABASE_URL.split("?")[0],
      HYDROAUTOCA_CHART_SPEC_JSON: JSON.stringify(spec),
    };
    if (organization?.branding) {
      workerEnv.HYDROAUTOCA_ORG_BRANDING_JSON = JSON.stringify(organization.branding);
    }

    const { stderr } = await execFileAsync(PYTHON_BIN, args, {
      cwd: WORKER_CWD,
      env: workerEnv,
      timeout: 120_000,
    });

    if (stderr) {
      console.warn(`Chart job ${jobId} stderr:`, stderr);
    }

    const project = await prisma.project.findUniqueOrThrow({ where: { id: spec.projectId } });
    const jobNum = project.jobNumber.replace(/\./g, "_");
    const filename = `${jobNum}_trend_chart_${jobId}.pdf`;
    const storageKey = path.posix.join(jobId, filename);
    const artifactPath = path.join(outputDir, filename);

    const fileStat = await stat(artifactPath);
    const fileContent = await readFile(artifactPath);
    const sha256 = createHash("sha256").update(fileContent).digest("hex");

    await prisma.exportArtifact.create({
      data: {
        exportJobId: jobId,
        filename,
        mimeType: "application/pdf",
        byteSize: fileStat.size,
        storageKey,
        sha256,
      },
    });

    await prisma.exportJob.update({
      where: { id: jobId },
      data: {
        status: "COMPLETE",
        completedAt: new Date(),
        dataSnapshotAt,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.exportJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        dataSnapshotAt,
        errorMessage: message,
      },
    });
    throw error;
  }
}
