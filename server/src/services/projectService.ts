import { prisma } from "../lib/prisma.js";

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

type SampleEventRecord = {
  id: string;
  sampleDate: Date;
  elev: number;
  nitrate: number;
  benzene: number;
  mtbe: number;
  toluene: number;
  xylene: number;
  pce: number;
  tphG: number;
};

type WellRecord = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  surveyedEasting: number | null;
  surveyedNorthing: number | null;
  geometrySrid: number | null;
  geometrySource: string | null;
  toc: number;
  dtw: number;
  elevation: number;
  sampleEvents: SampleEventRecord[];
};

type ProjectWithRelations = {
  id: string;
  projectName: string;
  projectAddress: string | null;
  clientName: string | null;
  siteName: string | null;
  jobNumber: string;
  exhibitDate: string;
  coordinateSystem: string | null;
  targetSrid: number | null;
  defaultSheetSize: string | null;
  sheet1Title: string;
  sheet2Title: string;
  sheet3Title: string;
  drawnBy: string | null;
  checkedBy: string | null;
  updatedAt: Date;
  wells: WellRecord[];
};

function toProjectResponse(project: ProjectWithRelations) {
  return {
    id: project.id,
    lastModified: project.updatedAt.getTime(),
    info: {
      projectName: project.projectName,
      projectAddress: project.projectAddress ?? "",
      clientName: project.clientName ?? "",
      siteName: project.siteName ?? "",
      jobNumber: project.jobNumber,
      date: project.exhibitDate,
      coordinateSystem: project.coordinateSystem ?? "",
      targetSrid: project.targetSrid ?? undefined,
      defaultSheetSize: project.defaultSheetSize ?? "LETTER_PORTRAIT",
      sheet1Title: project.sheet1Title,
      sheet2Title: project.sheet2Title,
      sheet3Title: project.sheet3Title,
      drawnBy: project.drawnBy ?? "",
      checkedBy: project.checkedBy ?? "",
    },
    wells: project.wells.map((well: WellRecord) => {
      const latestSample = well.sampleEvents[0];
      return {
        id: well.id,
        name: well.name,
        lat: well.lat,
        lon: well.lon,
        surveyedEasting: well.surveyedEasting ?? undefined,
        surveyedNorthing: well.surveyedNorthing ?? undefined,
        geometrySrid: well.geometrySrid ?? undefined,
        geometrySource: well.geometrySource ?? undefined,
        toc: well.toc,
        dtw: well.dtw,
        elevation: latestSample?.elev ?? well.elevation,
        lastSampleDate: latestSample ? formatDate(latestSample.sampleDate) : "",
        nitrate: latestSample?.nitrate ?? 0,
        benzene: latestSample?.benzene ?? 0,
        mtbe: latestSample?.mtbe ?? 0,
        toluene: latestSample?.toluene ?? 0,
        xylene: latestSample?.xylene ?? 0,
        pce: latestSample?.pce ?? 0,
        tphG: latestSample?.tphG ?? 0,
        historical: well.sampleEvents
          .slice()
          .sort((left: SampleEventRecord, right: SampleEventRecord) => left.sampleDate.getTime() - right.sampleDate.getTime())
          .map((sampleEvent: SampleEventRecord) => ({
            id: sampleEvent.id,
            date: formatDate(sampleEvent.sampleDate),
            elev: sampleEvent.elev,
            nitrate: sampleEvent.nitrate,
            benzene: sampleEvent.benzene,
            mtbe: sampleEvent.mtbe,
            toluene: sampleEvent.toluene,
            xylene: sampleEvent.xylene,
            pce: sampleEvent.pce,
            tphG: sampleEvent.tphG,
          })),
      };
    }),
  };
}

async function assertProjectAccess(projectId: string, organizationId: string) {
  return prisma.project.findFirstOrThrow({
    where: { id: projectId, organizationId },
  });
}

export async function listProjectsForUser(organizationId: string) {
  const projects = await prisma.project.findMany({
    where: { organizationId },
    orderBy: [{ updatedAt: "desc" }, { projectName: "asc" }],
    include: {
      _count: {
        select: {
          wells: true,
        },
      },
    },
  });

  return projects.map((project: { id: string; projectName: string; jobNumber: string; updatedAt: Date; _count: { wells: number } }) => ({
    id: project.id,
    projectName: project.projectName,
    jobNumber: project.jobNumber,
    lastModified: project.updatedAt.getTime(),
    wellCount: project._count.wells,
  }));
}

export async function getProjectById(projectId: string, organizationId: string) {
  const project = await prisma.project.findFirstOrThrow({
    where: { id: projectId, organizationId },
    include: {
      wells: {
        include: {
          sampleEvents: {
            orderBy: { sampleDate: "desc" },
          },
        },
      },
    },
  });

  return toProjectResponse(project);
}

export async function createProjectForUser(input: {
  userId: string;
  organizationId: string;
  projectName: string;
  projectAddress?: string;
  clientName?: string;
  siteName?: string;
  jobNumber: string;
  coordinateSystem?: string;
  targetSrid?: number;
}) {
  const slugBase = slugify(input.projectName);
  const existingProjectCount = await prisma.project.count({
    where: {
      organizationId: input.organizationId,
      slug: {
        startsWith: slugBase,
      },
    },
  });
  const projectSlug = existingProjectCount === 0 ? slugBase : `${slugBase}-${existingProjectCount + 1}`;

  const project = await prisma.project.create({
    data: {
      ownerId: input.userId,
      organizationId: input.organizationId,
      slug: projectSlug,
      projectName: input.projectName,
      projectAddress: input.projectAddress,
      clientName: input.clientName,
      siteName: input.siteName,
      jobNumber: input.jobNumber,
      exhibitDate: new Date().toLocaleDateString("en-US", { month: "short", year: "numeric" }).toUpperCase(),
      coordinateSystem: input.coordinateSystem,
      targetSrid: input.targetSrid,
      defaultSheetSize: "LETTER_PORTRAIT",
      sheet1Title: "POTENTIOMETRIC SURFACE MAP",
      sheet2Title: "ISO-CONCENTRATION MAP",
      sheet3Title: "HYDROGRAPH - HISTORICAL TRENDS",
      drawnBy: "",
      checkedBy: "",
      memberships: {
        create: {
          userId: input.userId,
          role: "OWNER",
        },
      },
    },
    include: {
      wells: {
        include: {
          sampleEvents: true,
        },
      },
    },
  });

  return toProjectResponse(project);
}

export async function updateProject(
  projectId: string,
  organizationId: string,
  input: Record<string, string | number | undefined>,
) {
  await assertProjectAccess(projectId, organizationId);

  const project = await prisma.project.update({
    where: { id: projectId },
    data: {
      projectName: typeof input.projectName === "string" ? input.projectName : undefined,
      projectAddress: typeof input.projectAddress === "string" ? input.projectAddress : undefined,
      clientName: typeof input.clientName === "string" ? input.clientName : undefined,
      siteName: typeof input.siteName === "string" ? input.siteName : undefined,
      jobNumber: typeof input.jobNumber === "string" ? input.jobNumber : undefined,
      exhibitDate: typeof input.date === "string" ? input.date : undefined,
      coordinateSystem: typeof input.coordinateSystem === "string" ? input.coordinateSystem : undefined,
      targetSrid: typeof input.targetSrid === "number" ? input.targetSrid : undefined,
      defaultSheetSize: typeof input.defaultSheetSize === "string" ? input.defaultSheetSize : undefined,
      sheet1Title: typeof input.sheet1Title === "string" ? input.sheet1Title : undefined,
      sheet2Title: typeof input.sheet2Title === "string" ? input.sheet2Title : undefined,
      sheet3Title: typeof input.sheet3Title === "string" ? input.sheet3Title : undefined,
      drawnBy: typeof input.drawnBy === "string" ? input.drawnBy : undefined,
      checkedBy: typeof input.checkedBy === "string" ? input.checkedBy : undefined,
    },
    include: {
      wells: {
        include: {
          sampleEvents: {
            orderBy: { sampleDate: "desc" },
          },
        },
      },
    },
  });

  return toProjectResponse(project);
}

export async function createWell(projectId: string, organizationId: string, input: {
  name: string;
  lat: number;
  lon: number;
  surveyedEasting?: number;
  surveyedNorthing?: number;
  geometrySrid?: number;
  geometrySource?: string;
  toc: number;
  dtw: number;
  lastSampleDate?: string;
  nitrate?: number;
  benzene?: number;
  mtbe?: number;
  toluene?: number;
  xylene?: number;
  pce?: number;
  tphG?: number;
}) {
  await assertProjectAccess(projectId, organizationId);

  const sampleDate = input.lastSampleDate ? new Date(input.lastSampleDate) : new Date();
  const well = await prisma.well.create({
    data: {
      projectId,
      name: input.name,
      lat: input.lat,
      lon: input.lon,
      surveyedEasting: input.surveyedEasting,
      surveyedNorthing: input.surveyedNorthing,
      geometrySrid: input.geometrySrid,
      geometrySource: input.geometrySource,
      toc: input.toc,
      dtw: input.dtw,
      elevation: input.toc - input.dtw,
      sampleEvents: {
        create: {
          sampleDate,
          elev: input.toc - input.dtw,
          nitrate: input.nitrate ?? 0,
          benzene: input.benzene ?? 0,
          mtbe: input.mtbe ?? 0,
          toluene: input.toluene ?? 0,
          xylene: input.xylene ?? 0,
          pce: input.pce ?? 0,
          tphG: input.tphG ?? 0,
        },
      },
    },
    include: {
      project: true,
      sampleEvents: {
        orderBy: { sampleDate: "desc" },
      },
    },
  });

  const latestSample = well.sampleEvents[0];
  return {
    id: well.id,
    name: well.name,
    lat: well.lat,
    lon: well.lon,
    surveyedEasting: well.surveyedEasting ?? undefined,
    surveyedNorthing: well.surveyedNorthing ?? undefined,
    geometrySrid: well.geometrySrid ?? undefined,
    geometrySource: well.geometrySource ?? undefined,
    toc: well.toc,
    dtw: well.dtw,
    elevation: well.elevation,
    lastSampleDate: latestSample ? formatDate(latestSample.sampleDate) : "",
    nitrate: latestSample?.nitrate ?? 0,
    benzene: latestSample?.benzene ?? 0,
    mtbe: latestSample?.mtbe ?? 0,
    toluene: latestSample?.toluene ?? 0,
    xylene: latestSample?.xylene ?? 0,
    pce: latestSample?.pce ?? 0,
    tphG: latestSample?.tphG ?? 0,
    historical: well.sampleEvents.map((sampleEvent: SampleEventRecord) => ({
      id: sampleEvent.id,
      date: formatDate(sampleEvent.sampleDate),
      elev: sampleEvent.elev,
      nitrate: sampleEvent.nitrate,
      benzene: sampleEvent.benzene,
      mtbe: sampleEvent.mtbe,
      toluene: sampleEvent.toluene,
      xylene: sampleEvent.xylene,
      pce: sampleEvent.pce,
      tphG: sampleEvent.tphG,
    })),
  };
}

export async function updateWell(wellId: string, organizationId: string, input: Record<string, string | number | undefined>) {
  const existing = await prisma.well.findFirstOrThrow({
    where: {
      id: wellId,
      project: { organizationId },
    },
  });

  const toc = typeof input.toc === "number" ? input.toc : existing.toc;
  const dtw = typeof input.dtw === "number" ? input.dtw : existing.dtw;

  const well = await prisma.well.update({
    where: { id: wellId },
    data: {
      name: typeof input.name === "string" ? input.name : undefined,
      lat: typeof input.lat === "number" ? input.lat : undefined,
      lon: typeof input.lon === "number" ? input.lon : undefined,
      surveyedEasting: typeof input.surveyedEasting === "number" ? input.surveyedEasting : undefined,
      surveyedNorthing: typeof input.surveyedNorthing === "number" ? input.surveyedNorthing : undefined,
      geometrySrid: typeof input.geometrySrid === "number" ? input.geometrySrid : undefined,
      geometrySource: typeof input.geometrySource === "string" ? input.geometrySource : undefined,
      toc,
      dtw,
      elevation: toc - dtw,
    },
    include: {
      sampleEvents: {
        orderBy: { sampleDate: "desc" },
      },
    },
  });

  const latestSample = well.sampleEvents[0];
  return {
    id: well.id,
    name: well.name,
    lat: well.lat,
    lon: well.lon,
    surveyedEasting: well.surveyedEasting ?? undefined,
    surveyedNorthing: well.surveyedNorthing ?? undefined,
    geometrySrid: well.geometrySrid ?? undefined,
    geometrySource: well.geometrySource ?? undefined,
    toc: well.toc,
    dtw: well.dtw,
    elevation: latestSample?.elev ?? well.elevation,
    lastSampleDate: latestSample ? formatDate(latestSample.sampleDate) : "",
    nitrate: latestSample?.nitrate ?? 0,
    benzene: latestSample?.benzene ?? 0,
    mtbe: latestSample?.mtbe ?? 0,
    toluene: latestSample?.toluene ?? 0,
    xylene: latestSample?.xylene ?? 0,
    pce: latestSample?.pce ?? 0,
    tphG: latestSample?.tphG ?? 0,
    historical: well.sampleEvents.map((sampleEvent: SampleEventRecord) => ({
      id: sampleEvent.id,
      date: formatDate(sampleEvent.sampleDate),
      elev: sampleEvent.elev,
      nitrate: sampleEvent.nitrate,
      benzene: sampleEvent.benzene,
      mtbe: sampleEvent.mtbe,
      toluene: sampleEvent.toluene,
      xylene: sampleEvent.xylene,
      pce: sampleEvent.pce,
      tphG: sampleEvent.tphG,
    })),
  };
}

export async function addSample(wellId: string, organizationId: string, input: {
  date: string;
  elev: number;
  nitrate?: number;
  benzene?: number;
  mtbe?: number;
  toluene?: number;
  xylene?: number;
  pce?: number;
  tphG?: number;
}) {
  await prisma.well.findFirstOrThrow({
    where: {
      id: wellId,
      project: { organizationId },
    },
  });

  const sample = await prisma.sampleEvent.create({
    data: {
      wellId,
      sampleDate: new Date(input.date),
      elev: input.elev,
      nitrate: input.nitrate ?? 0,
      benzene: input.benzene ?? 0,
      mtbe: input.mtbe ?? 0,
      toluene: input.toluene ?? 0,
      xylene: input.xylene ?? 0,
      pce: input.pce ?? 0,
      tphG: input.tphG ?? 0,
    },
  });

  await prisma.well.update({
    where: { id: wellId },
    data: {
      elevation: input.elev,
    },
  });

  return {
    id: sample.id,
    date: formatDate(sample.sampleDate),
    elev: sample.elev,
    nitrate: sample.nitrate,
    benzene: sample.benzene,
    mtbe: sample.mtbe,
    toluene: sample.toluene,
    xylene: sample.xylene,
    pce: sample.pce,
    tphG: sample.tphG,
  };
}

export async function updateSample(sampleId: string, organizationId: string, input: {
  date?: string;
  elev?: number;
  nitrate?: number;
  benzene?: number;
  mtbe?: number;
  toluene?: number;
  xylene?: number;
  pce?: number;
  tphG?: number;
}) {
  const existing = await prisma.sampleEvent.findFirstOrThrow({
    where: {
      id: sampleId,
      well: {
        project: { organizationId },
      },
    },
  });

  const sample = await prisma.sampleEvent.update({
    where: { id: sampleId },
    data: {
      sampleDate: typeof input.date === "string" ? new Date(input.date) : undefined,
      elev: typeof input.elev === "number" ? input.elev : undefined,
      nitrate: typeof input.nitrate === "number" ? input.nitrate : undefined,
      benzene: typeof input.benzene === "number" ? input.benzene : undefined,
      mtbe: typeof input.mtbe === "number" ? input.mtbe : undefined,
      toluene: typeof input.toluene === "number" ? input.toluene : undefined,
      xylene: typeof input.xylene === "number" ? input.xylene : undefined,
      pce: typeof input.pce === "number" ? input.pce : undefined,
      tphG: typeof input.tphG === "number" ? input.tphG : undefined,
    },
  });

  const latestSample = await prisma.sampleEvent.findFirst({
    where: { wellId: existing.wellId },
    orderBy: { sampleDate: "desc" },
  });

  if (latestSample?.id === sample.id && typeof input.elev === "number") {
    await prisma.well.update({
      where: { id: existing.wellId },
      data: { elevation: input.elev },
    });
  }

  return {
    id: sample.id,
    date: formatDate(sample.sampleDate),
    elev: sample.elev,
    nitrate: sample.nitrate,
    benzene: sample.benzene,
    mtbe: sample.mtbe,
    toluene: sample.toluene,
    xylene: sample.xylene,
    pce: sample.pce,
    tphG: sample.tphG,
  };
}
