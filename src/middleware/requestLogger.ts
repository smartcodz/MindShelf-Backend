import type { RequestHandler } from "express";
import { logger } from "../lib/logger.js";

// One line per finished request. What we log on purpose:
//   request id, method, path WITHOUT the query string, status, time, and the user id (a number).
// What we NEVER log: the body, the headers, the query string, emails, phone numbers, tokens.
// requestId must run BEFORE this middleware. requireAuth runs later, which is why we read
// req.user when the response is finished, not now.
export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();

  res.on("finish", () => {
    const level =
      res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";

    logger[level](
      {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl.split("?")[0],
        status: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
        userId: req.user?.id,
      },
      "request",
    );
  });

  next();
};
