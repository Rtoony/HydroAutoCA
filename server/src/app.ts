import path from "node:path";
import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import morgan from "morgan";
import { prisma } from "./lib/prisma.js";

import { env } from "./config/env.js";
import { checkPythonWorkerReadiness } from "./lib/workerRuntime.js";
import { attachCurrentUser } from "./middleware/attachUser.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { authRouter } from "./routes/authRoutes.js";
import { exhibitRouter } from "./routes/exhibitRoutes.js";
import { projectRouter } from "./routes/projectRoutes.js";
import { sessionRouter } from "./routes/sessionRoutes.js";
import { wellRouter } from "./routes/wellRoutes.js";
import { chartRouter } from "./routes/chartRoutes.js";
import { eventRouter } from "./routes/eventRoutes.js";
import { importRouter } from "./routes/importRoutes.js";
import { organizationRouter } from "./routes/organizationRoutes.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use(morgan("dev"));
  app.use("/static/logos", express.static(path.resolve(env.BRANDING_STORAGE_DIR)));

  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.get("/api/health/live", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.get("/api/health/ready", async (_request, response) => {
    const checks: Record<string, string> = {};

    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = "ok";
    } catch {
      checks.database = "unreachable";
    }

    const worker = await checkPythonWorkerReadiness();
    Object.assign(checks, worker.checks);

    const allOk = checks.database === "ok" && worker.ready;
    response
      .status(allOk ? 200 : 503)
      .json({ status: allOk ? "ok" : "degraded", checks });
  });

  // Auth routes are public (no token required)
  app.use("/api/auth", authRouter);

  // Everything below requires authentication
  app.use(attachCurrentUser);
  app.use("/api/session", sessionRouter);
  app.use("/api/projects", projectRouter);
  app.use("/api/wells", wellRouter);
  app.use("/api", exhibitRouter);
  app.use("/api", chartRouter);
  app.use("/api", eventRouter);
  app.use("/api", importRouter);
  app.use("/api/organizations", organizationRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
