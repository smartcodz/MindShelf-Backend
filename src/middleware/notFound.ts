import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";

// Runs only when no route answered. It hands a 404 to the error funnel.
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "We could not find what you asked for."));
};
