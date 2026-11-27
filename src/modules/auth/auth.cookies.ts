import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env.js";

export const REFRESH_COOKIE_NAME = "mindshelf_refresh";

// The browser sends this cookie ONLY to /api/v1/auth/..., never to /products and so on.
const REFRESH_COOKIE_PATH = "/api/v1/auth";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function baseOptions(): CookieOptions {
  return {
    httpOnly: true, // JavaScript on the page cannot read it
    // Secure = HTTPS only. Off in local development (plain http), on in production.
    // SameSite=None is only allowed by browsers together with Secure.
    secure: env.NODE_ENV === "production" || env.COOKIE_SAME_SITE === "none",
    sameSite: env.COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...baseOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * ONE_DAY_MS,
  });
}

// To delete a cookie we must use the same path, Secure and SameSite settings it was created with.
export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions());
}

// Returns the cookie text, or null if it is missing or looks wrong. No type casts needed:
// we narrow `unknown` step by step.
export function readRefreshCookie(req: Request): string | null {
  const cookies: unknown = req.cookies;

  if (
    typeof cookies !== "object" ||
    cookies === null ||
    !(REFRESH_COOKIE_NAME in cookies)
  ) {
    return null;
  }

  const value = cookies[REFRESH_COOKIE_NAME];
  if (typeof value !== "string" || value.length === 0 || value.length > 200) {
    return null;
  }
  return value;
}
