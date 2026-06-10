import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import type { Prisma } from "@prisma/client";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

const execFileAsync = promisify(execFile);

const WORKER_VERSION = "hydroexport-0.2.0";
const PYTHON_BIN = env.PYTHON_BIN;
const WORKER_MODULE = "hydroexport";
const WORKER_CWD = env.WORKER_CWD;
const EXPORT_STORAGE_DIR = env.EXPORT_STORAGE_DIR;

const DEFAULT_CONTOUR_INTERVALS: Record<string, number> = {
  elevation: 0.5,
  benzene: 50,
  mtbe: 20,
  toluene: 10,
  xylene: 20,
  nitrate: 2,
  pce: 5,
  tph_g: 100,
};

const DEFAULT_LAYER_CONFIG = {
  wells: true,
  contours: true,
  tin: false,
  basemap: true,
  gradient_arrow: true,
  well_labels: true,
};

export async function createExhibitSpec(
  projectId: string,
  organizationId: string,
  input: {
    name: string;
    exhibitType: string;
    surfaceParameter: string;
    selectedEventDate: string;
    interpretationBoundary?: Prisma.InputJsonValue;
    interpretationConfig?: Prisma.InputJsonValue;
    sheetSize?: string;
    targetSrid?: number;
    contourInterval?: number;
    basemapSource?: string;
    layerConfig?: Record<string, boolean>;
    titleBlockConfig?: Record<string, string>;
    viewportConfig?: Record<string, number>;
    mapFrameConfig?: Record<string, number>;
  },
) {
  // Verify project belongs to org
  await prisma.project.findFirstOrThrow({
    where: { id: projectId, organizationId },
  });

  const contourInterval = input.contourInterval
    ?? DEFAULT_CONTOUR_INTERVALS[input.surfaceParameter]
    ?? 0.5;

  return prisma.exhibitSpec.create({
    data: {
      projectId,
      organizationId,
      name: input.name,
      exhibitType: input.exhibitType,
      surfaceParameter: input.surfaceParameter,
      selectedEventDate: input.selectedEventDate,
      interpretationBoundary: input.interpretationBoundary ?? undefined,
      interpretationConfig: input.interpretationConfig ?? undefined,
      sheetSize: input.sheetSize ?? "LETTER_PORTRAIT",
      targetSrid: input.targetSrid ?? 2226,
      contourInterval,
      basemapSource: input.basemapSource ?? "esri_worldimagery",
      layerConfig: input.layerConfig ?? DEFAULT_LAYER_CONFIG,
      titleBlockConfig: input.titleBlockConfig ?? undefined,
      viewportConfig: input.viewportConfig ?? undefined,
      mapFrameConfig: input.mapFrameConfig ?? undefined,
    },
  });
}

export async function listExhibitSpecs(projectId: string, organizationId: string) {
  return prisma.exhibitSpec.findMany({
    where: { projectId, organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { exportJobs: true } },
    },
  });
}

export async function getExhibitSpec(exhibitSpecId: string, organizationId: string) {
  return prisma.exhibitSpec.findFirstOrThrow({
    where: { id: exhibitSpecId, organizationId },
    include: {
      exportJobs: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          artifacts: true,
        },
      },
    },
  });
}

export async function updateExhibitSpec(
  exhibitSpecId: string,
  organizationId: string,
  input: {
    name?: string;
    contourInterval?: number;
    selectedEventDate?: string;
    interpretationBoundary?: Prisma.InputJsonValue;
    interpretationConfig?: Prisma.InputJsonValue;
    basemapSource?: string;
    layerConfig?: Record<string, boolean>;
    titleBlockConfig?: Record<string, string>;
    viewportConfig?: Record<string, number>;
    mapFrameConfig?: Record<string, number>;
  },
) {
  await prisma.exhibitSpec.findFirstOrThrow({
    where: { id: exhibitSpecId, organizationId },
  });

  return prisma.exhibitSpec.update({
    where: { id: exhibitSpecId },
    data: {
      name: input.name,
      contourInterval: input.contourInterval,
      selectedEventDate: input.selectedEventDate,
      interpretationBoundary: input.interpretationBoundary ?? undefined,
      interpretationConfig: input.interpretationConfig ?? undefined,
      basemapSource: input.basemapSource,
      layerConfig: input.layerConfig ?? undefined,
      titleBlockConfig: input.titleBlockConfig ?? undefined,
      viewportConfig: input.viewportConfig ?? undefined,
      mapFrameConfig: input.mapFrameConfig ?? undefined,
    },
  });
}

function buildSpecSnapshot(spec: {
  id: string;
  projectId: string;
  name: string;
  exhibitType: string;
  surfaceParameter: string;
  selectedEventDate: string | null;
  interpretationBoundary: Prisma.JsonValue | null;
  interpretationConfig: Prisma.JsonValue | null;
  sheetSize: string;
  targetSrid: number;
  contourInterval: number;
  basemapSource: string;
  layerConfig: unknown;
  titleBlockConfig: unknown;
  viewportConfig: unknown;
  mapFrameConfig: unknown;
}) {
  return {
    exhibitSpecId: spec.id,
    projectId: spec.projectId,
    name: spec.name,
    exhibitType: spec.exhibitType,
    surfaceParameter: spec.surfaceParameter,
    selectedEventDate: spec.selectedEventDate,
    interpretationBoundary: spec.interpretationBoundary as Prisma.JsonValue | null,
    interpretationConfig: spec.interpretationConfig as Prisma.JsonValue | null,
    sheetSize: spec.sheetSize,
    targetSrid: spec.targetSrid,
    contourInterval: spec.contourInterval,
    basemapSource: spec.basemapSource,
    layerConfig: spec.layerConfig as Record<string, boolean> | null,
    titleBlockConfig: spec.titleBlockConfig as Record<string, string> | null,
    viewportConfig: spec.viewportConfig as Record<string, number> | null,
    mapFrameConfig: spec.mapFrameConfig as Record<string, number> | null,
  };
}

export async function createExportJob(
  exhibitSpecId: string,
  organizationId: string,
  format: "PDF" | "DXF",
) {
  const spec = await prisma.exhibitSpec.findFirstOrThrow({
    where: { id: exhibitSpecId, organizationId },
  });

  const job = await prisma.exportJob.create({
    data: {
      exhibitSpecId,
      organizationId,
      format,
      specSnapshot: buildSpecSnapshot(spec),
      workerVersion: WORKER_VERSION,
    },
  });

  // Execute synchronously for now (queue later)
  executeExportJob(job.id).catch((error) => {
    console.error(`Export job ${job.id} failed:`, error);
  });

  return job;
}

export async function getExportJob(jobId: string, organizationId: string) {
  return prisma.exportJob.findFirstOrThrow({
    where: { id: jobId, organizationId },
    include: {
      artifacts: true,
      exhibitSpec: true,
    },
  });
}

export async function getArtifactPath(artifactId: string, organizationId: string) {
  const artifact = await prisma.exportArtifact.findFirstOrThrow({
    where: {
      id: artifactId,
      exportJob: { organizationId },
    },
  });
  return path.join(EXPORT_STORAGE_DIR, artifact.storageKey);
}

async function executeExportJob(jobId: string) {
  // Mark as running
  const job = await prisma.exportJob.update({
    where: { id: jobId },
    data: { status: "RUNNING", startedAt: new Date() },
    include: { exhibitSpec: true },
  });

  const spec = job.exhibitSpec;
  if (!spec) {
    throw new Error(`Export job ${jobId} has no exhibit spec`);
  }
  const snapshot = job.specSnapshot as Record<string, unknown>;
  const dataSnapshotAt = new Date();

  // Fetch organization branding for the worker
  const organization = await prisma.organization.findUnique({
    where: { id: job.organizationId },
    select: { branding: true },
  });

  try {
    if (!spec.selectedEventDate) {
      throw new Error("Selected event date is required for authoritative map exports.");
    }

    const layerConfig = spec.layerConfig as Record<string, boolean>;
    const interpretationBoundary = spec.interpretationBoundary as Prisma.JsonValue | null;
    const interpretationConfig = spec.interpretationConfig as Prisma.JsonValue | null;
    if (layerConfig?.contours !== false && !interpretationBoundary) {
      throw new Error("Interpretation boundary is required when contour rendering is enabled.");
    }

    const formatExt = job.format.toLowerCase();
    const outputDir = path.join(EXPORT_STORAGE_DIR, jobId);
    const basemapMetadataPath = path.join(outputDir, "basemap-metadata.json");

    // Build CLI args for the Python worker
    const args = [
      "-m", WORKER_MODULE,
      "--project-id", spec.projectId,
      "--format", formatExt,
      "--parameter", spec.surfaceParameter,
      "--event-date", spec.selectedEventDate,
      "--contour-interval", String(spec.contourInterval),
      "--sheet-size", spec.sheetSize.toLowerCase(),
      "--srid", String(spec.targetSrid),
      "--basemap", spec.basemapSource,
      "--output-dir", outputDir,
      "--job-id", jobId,
    ];

    const viewportConfig = spec.viewportConfig as Record<string, number> | null;
    if (viewportConfig?.scale) {
      args.push("--scale", String(viewportConfig.scale));
    }
    if (typeof viewportConfig?.center_x === "number") {
      args.push("--center-x", String(viewportConfig.center_x));
    }
    if (typeof viewportConfig?.center_y === "number") {
      args.push("--center-y", String(viewportConfig.center_y));
    }

    if (layerConfig?.tin) {
      args.push("--tin");
    }
    if (layerConfig?.basemap === false) {
      args.push("--no-basemap");
    }

    // Title block config via env
    const titleBlockConfig = spec.titleBlockConfig as Record<string, string> | null;
    const workerEnv: Record<string, string> = {
      ...process.env,
      HYDROAUTOCA_DATABASE_URL: env.DATABASE_URL.split("?")[0],
      HYDROAUTOCA_BASEMAP_METADATA_PATH: basemapMetadataPath,
    };
    if (titleBlockConfig) {
      workerEnv.HYDROAUTOCA_TITLE_BLOCK_JSON = JSON.stringify(titleBlockConfig);
    }
    if (organization?.branding) {
      workerEnv.HYDROAUTOCA_ORG_BRANDING_JSON = JSON.stringify(organization.branding);
    }

    // Map frame config via env
    const mapFrameConfig = spec.mapFrameConfig as Record<string, number> | null;
    if (mapFrameConfig) {
      workerEnv.HYDROAUTOCA_MAP_FRAME_JSON = JSON.stringify(mapFrameConfig);
    }
    if (interpretationBoundary) {
      workerEnv.HYDROAUTOCA_INTERPRETATION_BOUNDARY_JSON = JSON.stringify(interpretationBoundary);
    }
    if (interpretationConfig) {
      workerEnv.HYDROAUTOCA_INTERPRETATION_CONFIG_JSON = JSON.stringify(interpretationConfig);
    }

    const { stdout, stderr } = await execFileAsync(PYTHON_BIN, args, {
      cwd: WORKER_CWD,
      env: workerEnv,
      timeout: 120_000,
    });

    if (stderr) {
      console.warn(`Export job ${jobId} stderr:`, stderr);
    }

    // Determine output filename
    const project = await prisma.project.findUniqueOrThrow({ where: { id: spec.projectId } });
    const jobNum = project.jobNumber.replace(/\./g, "_");
    const filename = `${jobNum}_${spec.surfaceParameter}_${jobId}.${formatExt}`;
    const storageKey = path.posix.join(jobId, filename);
    const artifactPath = path.join(outputDir, filename);

    // Read file metadata
    const fileStat = await stat(artifactPath);
    const fileContent = await readFile(artifactPath);
    const sha256 = createHash("sha256").update(fileContent).digest("hex");

    const mimeType = formatExt === "pdf" ? "application/pdf" : "application/dxf";

    let basemapMetadata: Prisma.InputJsonValue = {
      source: spec.basemapSource,
      renderAttempted: Boolean(layerConfig?.basemap && formatExt === "pdf"),
      status: layerConfig?.basemap === false ? "disabled" : formatExt === "pdf" ? "unknown" : "not_applicable",
      targetSrid: spec.targetSrid,
    };

    try {
      const basemapMetadataRaw = await readFile(basemapMetadataPath, "utf8");
      basemapMetadata = JSON.parse(basemapMetadataRaw) as Prisma.InputJsonValue;
    } catch {
      // Keep fallback metadata when the PDF path did not emit a basemap metadata file.
    }

    basemapMetadata = {
      ...(basemapMetadata as Record<string, unknown>),
      selectedEventDate: snapshot.selectedEventDate ?? spec.selectedEventDate,
      interpretationBoundaryApplied: Boolean(interpretationBoundary),
      interpretationBoundary: interpretationBoundary as Prisma.InputJsonValue | null,
      interpretationConfig: interpretationConfig as Prisma.InputJsonValue | null,
    };

    // Create artifact record
    await prisma.exportArtifact.create({
      data: {
        exportJobId: jobId,
        filename,
        mimeType,
        byteSize: fileStat.size,
        storageKey,
        sha256,
      },
    });

    // Mark complete
    await prisma.exportJob.update({
      where: { id: jobId },
      data: {
        status: "COMPLETE",
        completedAt: new Date(),
        dataSnapshotAt,
        basemapMetadata,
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
