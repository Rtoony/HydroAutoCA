import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().default(3001),
  CLIENT_ORIGIN: z.string().default("http://localhost:8080"),
  JWT_SECRET: z.string().min(16),
  DEV_AUTH_BYPASS: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value !== "false"),
  DEFAULT_ORGANIZATION_NAME: z.string().default("HydroAutoCA"),
  DEFAULT_USER_ROLE: z.enum(["OWNER", "ADMIN", "EDITOR", "VIEWER"]).default("ADMIN"),
  PYTHON_BIN: z.string().default("./python/venv/bin/python"),
  WORKER_CWD: z.string().default("./python"),
  EXPORT_STORAGE_DIR: z.string().default("./var/output"),
  UPLOAD_STORAGE_DIR: z.string().default("./var/uploads"),
  HYDROAUTOCA_TILE_CACHE_DIR: z.string().default("./var/tile-cache"),
  BRANDING_STORAGE_DIR: z.string().default("./var/branding"),
});

export const env = envSchema.parse(process.env);
