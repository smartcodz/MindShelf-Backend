import pino from "pino";
import { env } from "../config/env.js";

// Logs are JSON, one line each. In tests we keep them quiet.
// Rule for the whole project: never log passwords, tokens, emails or phone numbers.
export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : "info",
  redact: ["req.headers.authorization", "req.headers.cookie"],
});
