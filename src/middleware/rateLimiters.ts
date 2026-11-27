import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { RateLimitRequestHandler } from "express-rate-limit";
import { AppError } from "../lib/errors.js";

// The email typed in a form, lower-cased. Anything strange becomes "".
function emailFromBody(body: unknown): string {
  if (
    typeof body === "object" &&
    body !== null &&
    "email" in body &&
    typeof body.email === "string"
  ) {
    return body.email.trim().toLowerCase().slice(0, 254);
  }
  return "";
}

// What a limiter counts:
//  "ip"         one network address
//  "email"      one email, from ANY address (stops many IPs hitting one email)
//  "ipAndEmail" one network address trying one email
//  "user"       one logged-in account (requireAuth must run BEFORE this limiter)
type LimiterKey = "ip" | "email" | "ipAndEmail" | "user";

interface LimiterOptions {
  windowMs: number;
  limit: number;
  message: string;
  keyBy: LimiterKey;
  // true: only failed requests (status 400 and above) use up a try.
  skipSuccessfulRequests: boolean;
}

function keyFor(req: Request, keyBy: LimiterKey): string {
  // ipKeyGenerator makes IPv6 addresses safe to count (one home network = one key).
  const ip = ipKeyGenerator(req.ip ?? "unknown");
  switch (keyBy) {
    case "ip":
      return ip;
    case "email": {
      // No email in the body: count the IP instead, so every bad request does not share one bucket.
      const email = emailFromBody(req.body);
      return email === "" ? ip : `email:${email}`;
    }
    case "ipAndEmail":
      return `${ip}|${emailFromBody(req.body)}`;
    case "user":
      // If there is no user (a route without requireAuth), fall back to the IP.
      return req.user !== undefined ? `user:${req.user.id}` : ip;
  }
}

// One recipe for every limiter, so they all behave the same way.
// The counters live in this server's memory, so a restart clears them.
function buildLimiter(options: LimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests,
    keyGenerator: (req) => keyFor(req, options.keyBy),
    // We hand the error to our errorHandler, so the body is the standard error body.
    handler: (_req, _res, next) => {
      next(new AppError(429, "RATE_LIMITED", options.message));
    },
  });
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// ---------- Whole API ----------

// A safety net for everything under /api. Generous on purpose: a shop page makes several calls,
// and an office can share one IP. The endpoint limiters below are the strict ones.
export const apiLimiter = buildLimiter({
  windowMs: MINUTE,
  limit: 300,
  message: "Too many requests. Please slow down and try again in a minute.",
  keyBy: "ip",
  skipSuccessfulRequests: false,
});

// ---------- Login ----------

// 5 FAILED tries per 15 minutes for the same person (IP) trying the same email.
// A correct login does not use up a try.
export const loginLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 5,
  message: "Too many login attempts. Please wait 15 minutes and try again.",
  keyBy: "ipAndEmail",
  skipSuccessfulRequests: true,
});

// 10 FAILED tries per hour against one email, from ANY addresses.
// The limiter above stops one IP. This one stops an attacker who rotates IPs.
// Trade-off: someone else can use up these tries on purpose. "Forgot password" still works then.
export const loginEmailLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 10,
  message:
    "Too many failed login attempts for this account. Please wait an hour, or reset your password.",
  keyBy: "email",
  skipSuccessfulRequests: true,
});

// ---------- Register, verify, resend, forgot, reset ----------

// 10 sign-up attempts per hour from one IP (several honest customers can share one IP).
export const registerLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 10,
  message: "Too many sign-up attempts. Please try again in an hour.",
  keyBy: "ip",
  skipSuccessfulRequests: false,
});

// 5 sign-ups per hour for one email address from anywhere.
export const registerEmailLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 5,
  message:
    "Too many sign-up attempts for this email. Please try again in an hour.",
  keyBy: "email",
  skipSuccessfulRequests: false,
});

// 3 "send me the email again" requests per 15 minutes for the same IP and email.
// This also stops someone filling a stranger's inbox with our emails.
export const resendVerificationLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 3,
  message: "Too many requests. Please wait 15 minutes and try again.",
  keyBy: "ipAndEmail",
  skipSuccessfulRequests: false,
});

// 5 per hour for one inbox, whoever asks. One person cannot be mail-bombed from many IPs.
export const resendEmailLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 5,
  message: "Too many requests for this email. Please try again in an hour.",
  keyBy: "email",
  skipSuccessfulRequests: false,
});

// Same protection for the "forgot password" email.
export const forgotPasswordLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 3,
  message: "Too many requests. Please wait 15 minutes and try again.",
  keyBy: "ipAndEmail",
  skipSuccessfulRequests: false,
});

export const forgotPasswordEmailLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 5,
  message: "Too many requests for this email. Please try again in an hour.",
  keyBy: "email",
  skipSuccessfulRequests: false,
});

// The token is a secret nobody can guess, but each call still costs us a database query.
export const verifyEmailLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 20,
  message: "Too many attempts. Please wait 15 minutes and try again.",
  keyBy: "ip",
  skipSuccessfulRequests: false,
});

// Guessing a 256-bit token is impossible, but we still do not let anyone hammer the endpoint
// (each call also runs bcrypt, which costs us CPU).
export const resetPasswordLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  message: "Too many attempts. Please wait 15 minutes and try again.",
  keyBy: "ip",
  skipSuccessfulRequests: false,
});

// ---------- Event registration (open to guests) ----------

export const registrationIpLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 20,
  message:
    "Too many registrations from this connection. Please try again later.",
  keyBy: "ip",
  skipSuccessfulRequests: false,
});

// One email can register for a few events, but not fifty in an hour.
export const registrationEmailLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 5,
  message: "Too many registrations for this email. Please try again later.",
  keyBy: "email",
  skipSuccessfulRequests: false,
});

// ---------- Logged-in accounts ----------

// Counted PER ACCOUNT, not per IP: someone holding a stolen access token must not be able to
// guess the current password from many addresses. Only wrong passwords use up a try.
export const changePasswordLimiter = buildLimiter({
  windowMs: 15 * MINUTE,
  limit: 5,
  message: "Too many failed attempts. Please wait 15 minutes and try again.",
  keyBy: "user",
  skipSuccessfulRequests: true,
});

// Counted PER ACCOUNT, not per IP: honest customers can share one IP (a family, an office),
// and an attacker with many IPs still has only the accounts they own.
// Every attempt counts (even a refused one), because each attempt costs us database work.
// requireAuth must run BEFORE this limiter.
export const createOrderLimiter = buildLimiter({
  windowMs: HOUR,
  limit: 10,
  message: "Too many order attempts. Please wait a while and try again.",
  keyBy: "user",
  skipSuccessfulRequests: false,
});

// Per admin account. An admin screen makes several calls, so the limit is generous.
// It protects against a stolen admin token being used by a script. requireAdmin must run BEFORE it.
export const adminLimiter = buildLimiter({
  windowMs: MINUTE,
  limit: 120,
  message: "Too many requests. Please slow down and try again in a minute.",
  keyBy: "user",
  skipSuccessfulRequests: false,
});
