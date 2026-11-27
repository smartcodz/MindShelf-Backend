import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { logger } from "./lib/logger.js";
import { runExpirySweep } from "./modules/orders/orderExpiry.service.js";

const app = createApp();

// How often we cancel unpaid orders that passed their expiry time.
// POST /orders also does it first, so a new order never waits for this timer.
const EXPIRY_SWEEP_EVERY_MS = 5 * 60 * 1000;

const server = app.listen(env.PORT, () => {
  logger.info(`MindShelf API listening on port ${env.PORT}`);
  // Catch up on whatever expired while the API was off.
  void runExpirySweep();
});

const expiryTimer = setInterval(() => {
  void runExpirySweep();
}, EXPIRY_SWEEP_EVERY_MS);
// unref: this timer alone never keeps the program alive.
expiryTimer.unref();

// For example: the port is already used by another program.
server.on("error", (error) => {
  logger.error({ err: error }, "Server failed to start");
  process.exit(1);
});

// Hosts send SIGTERM when they stop or redeploy the app.
// Finish open requests first, then close the database connections.
async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`);
  clearInterval(expiryTimer);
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
