import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

// Only accept an id from the caller if it is short and plain. Otherwise make our own.
// This stops someone stuffing strange text into our logs.
const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get("X-Request-Id");
  const id =
    incoming !== undefined && SAFE_ID.test(incoming) ? incoming : randomUUID();

  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
};
