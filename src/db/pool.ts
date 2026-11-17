import pg from "pg";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";

// ONE pool for the whole app. Every request borrows a connection and gives it back.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL, // the POOLED Neon string
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// An idle connection can die (for example when Neon pauses). Without this
// listener, that event would crash the whole server.
pool.on("error", (err) => {
  logger.error({ err }, "Unexpected error on an idle database connection");
});
