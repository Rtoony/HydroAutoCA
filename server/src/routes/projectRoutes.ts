import { Router } from "express";

import { validateBody, validateParams } from "../middleware/validate.js";
import {
  createProjectSchema,
  createWellSchema,
  projectIdParamSchema,
  updateProjectSchema,
} from "../schemas/projectSchemas.js";
import { createProjectForUser, createWell, getProjectById, listProjectsForUser, updateProject } from "../services/projectService.js";

export const projectRouter = Router();

projectRouter.get("/", async (request, response) => {
  const projects = await listProjectsForUser(request.currentUser!.organizationId);
  response.json(projects);
});

projectRouter.post("/", validateBody(createProjectSchema), async (request, response) => {
  const project = await createProjectForUser({
    userId: request.currentUser!.id,
    organizationId: request.currentUser!.organizationId,
    ...request.body,
  });
  response.status(201).json(project);
});

projectRouter.get("/:projectId", validateParams(projectIdParamSchema), async (request, response) => {
  const project = await getProjectById(String(request.params.projectId), request.currentUser!.organizationId);
  response.json(project);
});

projectRouter.patch(
  "/:projectId",
  validateParams(projectIdParamSchema),
  validateBody(updateProjectSchema),
  async (request, response) => {
    const project = await updateProject(String(request.params.projectId), request.currentUser!.organizationId, request.body);
    response.json(project);
  },
);

projectRouter.post(
  "/:projectId/wells",
  validateParams(projectIdParamSchema),
  validateBody(createWellSchema),
  async (request, response) => {
    const well = await createWell(String(request.params.projectId), request.currentUser!.organizationId, request.body);
    response.status(201).json(well);
  },
);
