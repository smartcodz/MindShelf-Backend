import cors from "cors";
import express from "express";
import type { Express } from "express";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { AppError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { requestId } from "./middleware/requestId.js";
import { eventsRouter } from "./modules/events/events.routes.js";
import { productsRouter } from "./modules/products/products.routes.js";

// Builds the app but does NOT start it. server.ts starts it. Tests can reuse this.
export function createApp(): Express {
  const app = express();

  // Do not advertise that we use Express.
  app.disable("x-powered-by");

  // Order matters: each one runs top to bottom.
  app.use(requestId);

  // CORS: only the websites in CORS_ORIGINS may read our answers in a browser.
  // It sits before the routes, so even error responses (400, 404...) carry the permission headers
  // and the React app can read the error message.
  // exposedHeaders: without this, the browser hides these two headers from React's JavaScript.
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      exposedHeaders: ["X-Total-Count", "X-Request-Id"],
      maxAge: 600, // the browser may remember a "yes" for 10 minutes
    }),
  );

  app.use(express.json({ limit: "100kb" }));

  // Health check sits OUTSIDE /api/v1. It asks the database a trivial question.
  app.get("/health", async (req, res) => {
    try {
      await pool.query("SELECT 1");
    } catch (err) {
      logger.error(
        { err, requestId: req.requestId },
        "Health check: database unreachable",
      );
      throw new AppError(
        503,
        "DATABASE_UNAVAILABLE",
        "The database is not reachable right now.",
      );
    }
    res.json({ status: "ok" });
  });

  // Every module gets mounted on this router.
  const api = express.Router();
  api.use("/products", productsRouter);
  api.use("/events", eventsRouter);
  app.use("/api/v1", api);

  // These two must stay LAST.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
