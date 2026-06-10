import { Router } from "express";
import { z } from "zod";

import { validateBody, validateParams } from "../middleware/validate.js";
import { prisma } from "../lib/prisma.js";

const orgIdParamSchema = z.object({
  id: z.string().cuid(),
});

const logoUrlSchema = z
  .string()
  .refine(
    (value) => {
      try {
        return Boolean(new URL(value));
      } catch {
        return value.startsWith("/static/logos/");
      }
    },
    "logoUrl must be an absolute URL or a /static/logos/... path",
  );

const brandingSchema = z.object({
  logoUrl: logoUrlSchema.nullish(),
  address: z.string().max(200).nullish(),
  cityStateZip: z.string().max(120).nullish(),
  phone: z.string().max(30).nullish(),
  website: z.string().max(200).nullish(),
});

export const organizationRouter = Router();

organizationRouter.get(
  "/:id",
  validateParams(orgIdParamSchema),
  async (request, response) => {
    const org = await prisma.organization.findFirstOrThrow({
      where: {
        id: String(request.params.id),
        memberships: { some: { userId: request.currentUser!.id } },
      },
    });
    response.json(org);
  },
);

organizationRouter.patch(
  "/:id/branding",
  validateParams(orgIdParamSchema),
  validateBody(brandingSchema),
  async (request, response) => {
    // Verify membership
    await prisma.organization.findFirstOrThrow({
      where: {
        id: String(request.params.id),
        memberships: { some: { userId: request.currentUser!.id } },
      },
    });

    const org = await prisma.organization.update({
      where: { id: String(request.params.id) },
      data: { branding: request.body },
    });
    response.json(org);
  },
);
