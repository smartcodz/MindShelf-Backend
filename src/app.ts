import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import type { Express } from "express";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { AppError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { apiLimiter } from "./middleware/rateLimiters.js";
import { requestId } from "./middleware/requestId.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { securityHeaders } from "./middleware/securityHeaders.js";
import { accountRouter } from "./modules/account/account.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { adminBranchesRouter } from "./modules/branches/adminBranches.routes.js";
import { branchesRouter } from "./modules/branches/branches.routes.js";
import { adminEventsRouter } from "./modules/events/adminEvents.routes.js";
import { eventsRouter } from "./modules/events/events.routes.js";
import { adminOrdersRouter } from "./modules/orders/adminOrders.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { adminProductsRouter } from "./modules/products/adminProducts.routes.js";
import { productsRouter } from "./modules/products/products.routes.js";
import { adminRegistrationsRouter } from "./modules/registrations/adminRegistrations.routes.js";
import { registrationsRouter } from "./modules/registrations/registrations.routes.js";
import { siteRouter } from "./modules/site/site.routes.js";

// Builds the app but does NOT start it. server.ts starts it. Tests can reuse this.
export function createApp(): Express {
  const app = express();

  // Do not advertise that we use Express (helmet also removes the header).
  app.disable("x-powered-by");

  // The real visitor IP. A NUMBER of proxies in front of us, never `true`.
  // 0 locally. Ask your host before production: too low = everyone shares one limit,
  // too high = a visitor can fake X-Forwarded-For and skip the limits.
  app.set("trust proxy", env.TRUST_PROXY_HOPS);

  // Order matters: each one runs top to bottom.
  // The request id first, so every later log line and error carries it. Then one log line per request.
  app.use(requestId);
  app.use(requestLogger);

  // Secure headers. This API only answers JSON, so the policy is the strictest possible.
  app.use(securityHeaders);

  // CORS: only the websites in CORS_ORIGINS may read our answers in a browser.
  // It sits before the routes AND before the limiter, so even error responses (400, 404, 429...)
  // carry the permission headers and the React app can read the error message.
  // exposedHeaders: without this, the browser hides these two headers from React's JavaScript.
  // (Request headers such as Idempotency-Key need no setting: cors allows
  // the headers the browser asks for.)
  // credentials: true lets the browser send and receive the refresh cookie.
  // It only works with an EXPLICIT list of origins, never "*". Ours is an explicit list.
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      exposedHeaders: ["X-Total-Count", "X-Request-Id"],
      maxAge: 600, // the browser may remember a "yes" for 10 minutes
    }),
  );

  // A general safety net for the whole API, per IP. The endpoint limiters are the strict ones.
  app.use("/api", apiLimiter);

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser()); // fills req.cookies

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
  api.use("/registrations", registrationsRouter);
  api.use("/branches", branchesRouter);
  api.use("/orders", ordersRouter);
  api.use("/auth", authRouter);
  api.use("/account", accountRouter);
  api.use("/site", siteRouter);
  api.use("/admin/products", adminProductsRouter);
  api.use("/admin/events", adminEventsRouter);
  api.use("/admin/registrations", adminRegistrationsRouter);
  api.use("/admin/branches", adminBranchesRouter);
  api.use("/admin/orders", adminOrdersRouter);
  app.use("/api/v1", api);

  // These two must stay LAST.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
