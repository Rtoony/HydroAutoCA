import type { OrganizationRole } from "@prisma/client";

export interface CurrentUserContext {
  id: string;
  email: string;
  name: string;
  organizationId: string;
  organizationName: string;
  membershipRole: OrganizationRole;
}

declare global {
  namespace Express {
    interface Request {
      currentUser?: CurrentUserContext;
    }
  }
}

export {};
