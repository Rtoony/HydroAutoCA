import { Router } from "express";

import { validateBody, validateParams } from "../middleware/validate.js";
import { projectIdParamSchema } from "../schemas/projectSchemas.js";
import {
  chartSpecIdParamSchema,
  createChartSpecSchema,
  updateChartSpecSchema,
} from "../schemas/chartSchemas.js";
import {
  createChartJob,
  createChartSpec,
  deleteChartSpec,
  getChartSpec,
  listChartSpecs,
  updateChartSpec,
} from "../services/chartService.js";

export const chartRouter = Router();

// List chart specs for a project
chartRouter.get(
  "/projects/:projectId/charts",
  validateParams(projectIdParamSchema),
  async (request, response) => {
    const specs = await listChartSpecs(
      String(request.params.projectId),
      request.currentUser!.organizationId,
    );
    response.json(specs);
  },
);

// Create a new chart spec
chartRouter.post(
  "/projects/:projectId/charts",
  validateParams(projectIdParamSchema),
  validateBody(createChartSpecSchema),
  async (request, response) => {
    const spec = await createChartSpec(
      String(request.params.projectId),
      request.currentUser!.organizationId,
      request.body,
    );
    response.status(201).json(spec);
  },
);

// Get a specific chart spec
chartRouter.get(
  "/charts/:chartSpecId",
  validateParams(chartSpecIdParamSchema),
  async (request, response) => {
    const spec = await getChartSpec(
      String(request.params.chartSpecId),
      request.currentUser!.organizationId,
    );
    response.json(spec);
  },
);

// Update a chart spec
chartRouter.patch(
  "/charts/:chartSpecId",
  validateParams(chartSpecIdParamSchema),
  validateBody(updateChartSpecSchema),
  async (request, response) => {
    const spec = await updateChartSpec(
      String(request.params.chartSpecId),
      request.currentUser!.organizationId,
      request.body,
    );
    response.json(spec);
  },
);

// Delete a chart spec
chartRouter.delete(
  "/charts/:chartSpecId",
  validateParams(chartSpecIdParamSchema),
  async (request, response) => {
    await deleteChartSpec(
      String(request.params.chartSpecId),
      request.currentUser!.organizationId,
    );
    response.status(204).end();
  },
);

// --- Export Jobs ---

// Create an export job from a chart spec
chartRouter.post(
  "/charts/:chartSpecId/jobs",
  validateParams(chartSpecIdParamSchema),
  async (request, response) => {
    const job = await createChartJob(
      String(request.params.chartSpecId),
      request.currentUser!.organizationId,
    );
    response.status(202).json(job);
  },
);
