import { Router } from "express";
import path from "node:path";

import { validateBody, validateParams } from "../middleware/validate.js";
import { projectIdParamSchema } from "../schemas/projectSchemas.js";
import {
  createExhibitSpecSchema,
  createExportJobSchema,
  exhibitSpecIdParamSchema,
  exportJobIdParamSchema,
  updateExhibitSpecSchema,
} from "../schemas/exhibitSchemas.js";
import {
  createExhibitSpec,
  createExportJob,
  getArtifactPath,
  getExhibitSpec,
  getExportJob,
  listExhibitSpecs,
  updateExhibitSpec,
} from "../services/exhibitService.js";

export const exhibitRouter = Router();

// --- Exhibit Specs ---

// List specs for a project
exhibitRouter.get(
  "/projects/:projectId/exhibits",
  validateParams(projectIdParamSchema),
  async (request, response) => {
    const specs = await listExhibitSpecs(
      String(request.params.projectId),
      request.currentUser!.organizationId,
    );
    response.json(specs);
  },
);

// Create a new exhibit spec
exhibitRouter.post(
  "/projects/:projectId/exhibits",
  validateParams(projectIdParamSchema),
  validateBody(createExhibitSpecSchema),
  async (request, response) => {
    const spec = await createExhibitSpec(
      String(request.params.projectId),
      request.currentUser!.organizationId,
      request.body,
    );
    response.status(201).json(spec);
  },
);

// Get a specific exhibit spec with recent jobs
exhibitRouter.get(
  "/exhibits/:exhibitSpecId",
  validateParams(exhibitSpecIdParamSchema),
  async (request, response) => {
    const spec = await getExhibitSpec(
      String(request.params.exhibitSpecId),
      request.currentUser!.organizationId,
    );
    response.json(spec);
  },
);

exhibitRouter.patch(
  "/exhibits/:exhibitSpecId",
  validateParams(exhibitSpecIdParamSchema),
  validateBody(updateExhibitSpecSchema),
  async (request, response) => {
    const spec = await updateExhibitSpec(
      String(request.params.exhibitSpecId),
      request.currentUser!.organizationId,
      request.body,
    );
    response.json(spec);
  },
);

// --- Export Jobs ---

// Create an export job from a spec
exhibitRouter.post(
  "/exhibits/:exhibitSpecId/jobs",
  validateParams(exhibitSpecIdParamSchema),
  validateBody(createExportJobSchema),
  async (request, response) => {
    const job = await createExportJob(
      String(request.params.exhibitSpecId),
      request.currentUser!.organizationId,
      request.body.format,
    );
    response.status(202).json(job);
  },
);

// Get export job status + artifacts
exhibitRouter.get(
  "/export-jobs/:jobId",
  validateParams(exportJobIdParamSchema),
  async (request, response) => {
    const job = await getExportJob(
      String(request.params.jobId),
      request.currentUser!.organizationId,
    );
    response.json(job);
  },
);

// Download an artifact
exhibitRouter.get(
  "/export-jobs/:jobId/artifacts/:artifactId/download",
  async (request, response) => {
    const filePath = await getArtifactPath(
      String(request.params.artifactId),
      request.currentUser!.organizationId,
    );
    response.download(filePath, path.basename(filePath));
  },
);
