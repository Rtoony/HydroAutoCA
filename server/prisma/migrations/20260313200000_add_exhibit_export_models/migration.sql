-- CreateEnum
CREATE TYPE "ExportJobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETE', 'FAILED');

-- CreateEnum
CREATE TYPE "ExhibitFormat" AS ENUM ('PDF', 'DXF');

-- CreateTable
CREATE TABLE "ExhibitSpec" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "exhibitType" TEXT NOT NULL,
    "surfaceParameter" TEXT NOT NULL,
    "sheetSize" TEXT NOT NULL DEFAULT 'LETTER_PORTRAIT',
    "targetSrid" INTEGER NOT NULL DEFAULT 2226,
    "contourInterval" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "basemapSource" TEXT NOT NULL DEFAULT 'esri_worldimagery',
    "layerConfig" JSONB NOT NULL,
    "titleBlockConfig" JSONB,
    "viewportConfig" JSONB,
    "mapFrameConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExhibitSpec_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExportJob" (
    "id" TEXT NOT NULL,
    "exhibitSpecId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "format" "ExhibitFormat" NOT NULL,
    "status" "ExportJobStatus" NOT NULL DEFAULT 'PENDING',
    "specSnapshot" JSONB NOT NULL,
    "workerVersion" TEXT,
    "dataSnapshotAt" TIMESTAMP(3),
    "basemapMetadata" JSONB,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExportArtifact" (
    "id" TEXT NOT NULL,
    "exportJobId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExportArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExhibitSpec_projectId_idx" ON "ExhibitSpec"("projectId");

-- CreateIndex
CREATE INDEX "ExhibitSpec_organizationId_idx" ON "ExhibitSpec"("organizationId");

-- CreateIndex
CREATE INDEX "ExportJob_exhibitSpecId_idx" ON "ExportJob"("exhibitSpecId");

-- CreateIndex
CREATE INDEX "ExportJob_organizationId_status_idx" ON "ExportJob"("organizationId", "status");

-- CreateIndex
CREATE INDEX "ExportArtifact_exportJobId_idx" ON "ExportArtifact"("exportJobId");

-- AddForeignKey
ALTER TABLE "ExhibitSpec" ADD CONSTRAINT "ExhibitSpec_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportJob" ADD CONSTRAINT "ExportJob_exhibitSpecId_fkey" FOREIGN KEY ("exhibitSpecId") REFERENCES "ExhibitSpec"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportArtifact" ADD CONSTRAINT "ExportArtifact_exportJobId_fkey" FOREIGN KEY ("exportJobId") REFERENCES "ExportJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
