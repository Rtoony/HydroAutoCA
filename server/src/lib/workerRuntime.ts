import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

import { env } from "../config/env.js";

const execFileAsync = promisify(execFile);
export const WORKER_MODULE = "hydroexport";

async function checkPathAccess(targetPath: string, mode: number) {
  await access(targetPath, mode);
}

export async function checkPythonWorkerReadiness() {
  const checks: Record<string, string> = {};

  try {
    await checkPathAccess(env.PYTHON_BIN, constants.X_OK);
    checks.pythonBin = "ok";
  } catch {
    checks.pythonBin = `not executable: ${env.PYTHON_BIN}`;
  }

  try {
    await checkPathAccess(env.WORKER_CWD, constants.R_OK);
    checks.workerCwd = "ok";
  } catch {
    checks.workerCwd = `not readable: ${env.WORKER_CWD}`;
  }

  try {
    await checkPathAccess(path.join(env.WORKER_CWD, WORKER_MODULE), constants.R_OK);
    checks.workerModule = "ok";
  } catch {
    checks.workerModule = `not found: ${path.join(env.WORKER_CWD, WORKER_MODULE)}`;
  }

  for (const [name, targetPath] of [
    ["exportStorageDir", env.EXPORT_STORAGE_DIR],
    ["uploadStorageDir", env.UPLOAD_STORAGE_DIR],
    ["tileCacheDir", env.HYDROAUTOCA_TILE_CACHE_DIR],
    ["brandingStorageDir", env.BRANDING_STORAGE_DIR],
  ] as const) {
    try {
      await checkPathAccess(targetPath, constants.R_OK | constants.W_OK);
      checks[name] = "ok";
    } catch {
      checks[name] = `not writable: ${targetPath}`;
    }
  }

  if (checks.pythonBin === "ok" && checks.workerCwd === "ok" && checks.workerModule === "ok") {
    try {
      await execFileAsync(
        env.PYTHON_BIN,
        ["-c", "import hydroexport"],
        {
          cwd: env.WORKER_CWD,
          env: {
            ...process.env,
            HYDROAUTOCA_TILE_CACHE_DIR: env.HYDROAUTOCA_TILE_CACHE_DIR,
          },
          timeout: 5_000,
        },
      );
      checks.workerImport = "ok";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      checks.workerImport = `import failed: ${message}`;
    }
  } else {
    checks.workerImport = "skipped";
  }

  const ready = Object.entries(checks)
    .filter(([name]) => name !== "workerImport" || checks.workerImport !== "skipped")
    .every(([, value]) => value === "ok");

  return { ready, checks };
}
