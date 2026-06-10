import { Router } from "express";
import { z } from "zod";

import { validateBody, validateParams } from "../middleware/validate.js";
import { createImportJob, executeImport } from "../services/importService.js";

const projectIdParamSchema = z.object({
  projectId: z.string().cuid(),
});

const importRequestSchema = z.object({
  sourceDocumentId: z.string().cuid(),
  mapping: z.object({
    wellName: z.string(),                       // column letter (e.g. "A")
    sampleDate: z.string(),                     // column letter (e.g. "B")
    elevation: z.string().optional(),           // column letter (e.g. "H")
    analytes: z.record(z.string()),             // { benzene: "K", tph_g: "J" }
    dataStartRow: z.number().int().min(0).optional(), // 0-indexed, skip headers
    sheetName: z.string().optional(),           // specific sheet name
  }),
});

export const importRouter = Router();

importRouter.post(
  "/projects/:projectId/imports",
  validateParams(projectIdParamSchema),
  validateBody(importRequestSchema),
  async (request, response) => {
    const projectId = String(request.params.projectId);
    const { sourceDocumentId, mapping } = request.body;
    const organizationId = request.currentUser!.organizationId;

    const job = await createImportJob(
      projectId,
      organizationId,
      sourceDocumentId,
      mapping,
    );

    // Fire-and-forget (same pattern as export jobs)
    executeImport(job.id).catch((error) => {
      console.error(`Import job ${job.id} failed:`, error);
    });

    response.status(202).json(job);
  },
);
