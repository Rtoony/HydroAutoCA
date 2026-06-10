import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";

export const authRouter = Router();

authRouter.post("/login", async (request, response, next) => {
  try {
    const { username, password } = request.body ?? {};

    if (!username || !password) {
      response.status(400).json({ message: "Username and password are required." });
      return;
    }

    // Allow login by email or username (name field)
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: username },
          { name: username },
        ],
        isActive: true,
      },
      include: {
        memberships: {
          where: { isDefault: true },
          include: { organization: true },
          take: 1,
        },
      },
    });

    if (!user || !user.passwordHash) {
      response.status(401).json({ message: "Invalid username or password." });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      response.status(401).json({ message: "Invalid username or password." });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const membership = user.memberships[0];

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        orgId: membership?.organizationId ?? user.organizationId,
        role: membership?.role ?? "VIEWER",
      },
      env.JWT_SECRET,
      { expiresIn: "24h" },
    );

    response.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (error) {
    next(error);
  }
});
