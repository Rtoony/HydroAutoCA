import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { OrganizationRole } from "@prisma/client";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

export async function attachCurrentUser(request: Request, response: Response, next: NextFunction) {
  try {
    const authHeader = request.header("authorization");
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : request.cookies?.auth;

    if (!token) {
      if (env.DEV_AUTH_BYPASS) {
        // Dev bypass: use default user without auth
        const resolvedEmail = "engineer@hydroautoca.local";
        const resolvedName = "HydroAuto Engineer";
        const organizationName = env.DEFAULT_ORGANIZATION_NAME;
        const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

        const organization = await prisma.organization.upsert({
          where: { slug },
          update: { name: organizationName },
          create: { name: organizationName, slug },
        });

        const user = await prisma.user.upsert({
          where: { email: resolvedEmail },
          update: { name: resolvedName, lastLoginAt: new Date() },
          create: { email: resolvedEmail, name: resolvedName, organizationId: organization.id, lastLoginAt: new Date() },
        });

        request.currentUser = {
          id: user.id,
          email: user.email,
          name: user.name,
          organizationId: organization.id,
          organizationName: organization.name,
          membershipRole: OrganizationRole.ADMIN,
        };
        return next();
      }

      response.status(401).json({ message: "Authentication is required." });
      return;
    }

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
    } catch {
      response.status(401).json({ message: "Invalid or expired token." });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub as string },
      include: {
        memberships: {
          where: { organizationId: payload.orgId as string },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      response.status(401).json({ message: "User not found or inactive." });
      return;
    }

    const membership = user.memberships[0];
    const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });

    request.currentUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      organizationId: membership?.organizationId ?? user.organizationId,
      organizationName: org?.name ?? env.DEFAULT_ORGANIZATION_NAME,
      membershipRole: membership?.role ?? OrganizationRole.VIEWER,
    };
    next();
  } catch (error) {
    next(error);
  }
}
