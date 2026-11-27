import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

// Cookie endpoints need an extra check. A browser attaches cookies automatically, so a
// bad website could try to make a visitor's browser call /auth/refresh without them knowing (CSRF).
// Browsers always send an Origin header on such POST requests and a bad site cannot fake it.
// We accept only our own websites (CORS_ORIGINS) and a JSON body.
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");

  if (origin === undefined || !env.CORS_ORIGINS.includes(origin)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "This request is not allowed from this website.",
    );
  }

  const contentType = (req.get("content-type") ?? "").toLowerCase();
  if (!contentType.startsWith("application/json")) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "This request is not allowed from this website.",
    );
  }

  next();
};
