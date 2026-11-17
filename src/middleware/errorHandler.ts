import type { ErrorRequestHandler, Response } from "express";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import type { ErrorBody } from "../types/errors.js";

function sendError(
  res: Response,
  status: number,
  error: ErrorBody["error"],
): void {
  const body: ErrorBody = { error };
  res.status(status).json(body);
}

// Express's JSON reader attaches a `type` to its own errors. We read it safely.
function getBodyParserType(err: unknown): string | null {
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    typeof err.type === "string"
  ) {
    return err.type;
  }
  return null;
}

// This is the ONLY place that turns an error into an HTTP response.
// Express knows it is an error handler because it has exactly FOUR parameters.
export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  req,
  res,
  next,
) => {
  // If a response is already half sent, we cannot start a new one. Let Express finish.
  if (res.headersSent) {
    next(err);
    return;
  }

  // 1. Expected problems that our own code threw on purpose.
  if (err instanceof AppError) {
    if (err.status >= 500) {
      logger.error({ err, requestId: req.requestId }, err.message);
    }
    sendError(res, err.status, {
      code: err.code,
      message: err.message,
      details: err.details,
    });
    return;
  }

  // 2. Problems reading the request body.
  const bodyParserType = getBodyParserType(err);
  if (bodyParserType === "entity.parse.failed") {
    sendError(res, 400, {
      code: "VALIDATION_ERROR",
      message: "The request body is not valid JSON.",
    });
    return;
  }
  if (bodyParserType === "entity.too.large") {
    sendError(res, 413, {
      code: "PAYLOAD_TOO_LARGE",
      message: "The request body is too large.",
    });
    return;
  }

  // 3. Anything unexpected. The real cause goes to the log with the request id.
  //    The customer only sees a generic message. No SQL, no stack trace, no secrets.
  logger.error(
    { err, requestId: req.requestId, method: req.method, path: req.path },
    "Unhandled error",
  );
  sendError(res, 500, {
    code: "INTERNAL_ERROR",
    message: "Something went wrong on our side. Please try again.",
  });
};
