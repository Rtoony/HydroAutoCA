-- Add provenance tracking to SampleEvent
ALTER TABLE "SampleEvent" ADD COLUMN IF NOT EXISTS "sourceDocumentId" TEXT;
ALTER TABLE "SampleEvent" ADD COLUMN IF NOT EXISTS "importJobId" TEXT;

ALTER TABLE "SampleEvent" ADD CONSTRAINT "SampleEvent_sourceDocumentId_fkey"
  FOREIGN KEY ("sourceDocumentId") REFERENCES "SourceDocument"(id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SampleEvent" ADD CONSTRAINT "SampleEvent_importJobId_fkey"
  FOREIGN KEY ("importJobId") REFERENCES "ImportJob"(id) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "SampleEvent_sourceDocumentId_idx" ON "SampleEvent"("sourceDocumentId");
CREATE INDEX "SampleEvent_importJobId_idx" ON "SampleEvent"("importJobId");
