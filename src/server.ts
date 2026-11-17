import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { logger } from "./lib/logger.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`MindShelf API listening on port ${env.PORT}`);
});

// For example: the port is already used by another program.
server.on("error", (error) => {
  logger.error({ err: error }, "Server failed to start");
  process.exit(1);
});

// Hosts send SIGTERM when they stop or redeploy the app.
// Finish open requests first, then close the database connections.
async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
