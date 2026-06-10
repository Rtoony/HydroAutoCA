import { Router } from "express";

import { validateParams } from "../middleware/validate.js";
import { projectIdParamSchema } from "../schemas/projectSchemas.js";
import { discoverMonitoringEvents, listMonitoringEvents } from "../services/eventService.js";

export const eventRouter = Router();

// List monitoring events for a project
eventRouter.get(
  "/projects/:projectId/events",
  validateParams(projectIdParamSchema),
  async (request, response) => {
    const events = await listMonitoringEvents(
      String(request.params.projectId),
      request.currentUser!.organizationId,
    );
    response.json(events);
  },
);

// Discover/Create monitoring events from existing SampleEvents
eventRouter.post(
  "/projects/:projectId/events/discover",
  validateParams(projectIdParamSchema),
  async (request, response) => {
    const events = await discoverMonitoringEvents(
      String(request.params.projectId),
      request.currentUser!.organizationId,
    );
    response.json(events);
  },
);
