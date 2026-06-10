import { prisma } from "../lib/prisma.js";
import type { Prisma } from "@prisma/client";

export async function getOrganization(organizationId: string) {
  return prisma.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });
}

export async function updateBranding(
  organizationId: string,
  branding: Prisma.InputJsonValue,
) {
  return prisma.organization.update({
    where: { id: organizationId },
    data: { branding },
  });
}

export type OrgBranding = {
  logoUrl?: string;
  address?: string;
  cityStateZip?: string;
  phone?: string;
  website?: string;
};

export const DEFAULT_BRANDING: OrgBranding = {
  logoUrl: "/static/logos/default-hydroautoca.png",
  address: "123 Aquifer Lane",
  cityStateZip: "Santa Rosa, CA 95401",
  phone: "(707) 555-0123",
  website: "www.hydroautoca.local",
};
