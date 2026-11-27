import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors.js";
import { validateInput } from "../../lib/validate.js";
import { setRefreshCookie } from "../auth/auth.cookies.js";
import {
  changePasswordBodySchema,
  updateProfileBodySchema,
} from "./account.schemas.js";
import * as accountService from "./account.service.js";

// The user id comes ONLY from the verified token. Nothing in the URL or the body can change it.
export function currentUserId(req: Request): number {
  // requireAuth always sets req.user. This check is for TypeScript and for safety.
  if (req.user === undefined) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }
  return req.user.id;
}

export const getProfile: RequestHandler = async (req, res) => {
  const profile = await accountService.getProfile(currentUserId(req));
  res.set("Cache-Control", "no-store"); // personal data must not be cached
  res.json(profile);
};

export const updateProfile: RequestHandler = async (req, res) => {
  const input = validateInput(updateProfileBodySchema, req.body);
  const profile = await accountService.updateProfile(currentUserId(req), input);
  res.set("Cache-Control", "no-store");
  res.json(profile);
};

export const changePassword: RequestHandler = async (req, res) => {
  const input = validateInput(changePasswordBodySchema, req.body);
  const refreshToken = await accountService.changePassword(
    currentUserId(req),
    input,
  );

  setRefreshCookie(res, refreshToken); // this device stays logged in
  res.set("Cache-Control", "no-store");
  res.json({ changed: true });
};
