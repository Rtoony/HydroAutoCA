import type { Server } from "node:http";

import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";

import { createApp } from "./app.js";

async function shutdown(signal: string, server?: Server) {
  console.log(`Received ${signal}, shutting down HydroAutoCA API`);

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }

  await prisma.$disconnect();
}

async function main() {
  await prisma.$connect();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`HydroAutoCA API listening on port ${env.PORT}`);
  });

  const handleSignal = async (signal: string) => {
    try {
      await shutdown(signal, server);
      process.exit(0);
    } catch (error) {
      console.error("Failed to shut down cleanly", error);
      process.exit(1);
    }
  };

  process.once("SIGINT", () => {
    void handleSignal("SIGINT");
  });

  process.once("SIGTERM", () => {
    void handleSignal("SIGTERM");
  });
}

main().catch((error) => {
  console.error(error);
  void prisma.$disconnect();
  process.exit(1);
});
