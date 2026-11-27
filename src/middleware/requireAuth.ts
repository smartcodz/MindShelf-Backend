import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";
import { verifyAccessToken } from "../lib/tokens.js";

const BEARER_PREFIX = "Bearer ";

// The guard at the door: no valid wristband, no entry.
// Express 5 sends a thrown error to the errorHandler, so we can simply throw.
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (header === undefined || !header.startsWith(BEARER_PREFIX)) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  const payload = verifyAccessToken(header.slice(BEARER_PREFIX.length).trim());

  if (payload === null) {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Your session has expired. Please log in again.",
    );
  }

  req.user = { id: payload.userId, role: payload.role };
  next();
};
