import { Router } from "express";

import { validateBody, validateParams } from "../middleware/validate.js";
import { createSampleSchema, sampleIdParamSchema, updateSampleSchema, updateWellSchema, wellIdParamSchema } from "../schemas/projectSchemas.js";
import { addSample, updateSample, updateWell } from "../services/projectService.js";

export const wellRouter = Router();

wellRouter.patch("/:wellId", validateParams(wellIdParamSchema), validateBody(updateWellSchema), async (request, response) => {
  const well = await updateWell(String(request.params.wellId), request.currentUser!.organizationId, request.body);
  response.json(well);
});

wellRouter.post("/:wellId/samples", validateParams(wellIdParamSchema), validateBody(createSampleSchema), async (request, response) => {
  const sample = await addSample(String(request.params.wellId), request.currentUser!.organizationId, request.body);
  response.status(201).json(sample);
});

wellRouter.patch("/samples/:sampleId", validateParams(sampleIdParamSchema), validateBody(updateSampleSchema), async (request, response) => {
  const sample = await updateSample(String(request.params.sampleId), request.currentUser!.organizationId, request.body);
  response.json(sample);
});
