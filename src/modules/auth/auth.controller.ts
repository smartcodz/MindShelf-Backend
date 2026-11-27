import type { RequestHandler } from "express";
import { AppError } from "../../lib/errors.js";
import { validateInput } from "../../lib/validate.js";
import type { LoginResult } from "../../types/auth.js";
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from "./auth.cookies.js";
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resendVerificationBodySchema,
  resetPasswordBodySchema,
  verifyEmailBodySchema,
} from "./auth.schemas.js";
import * as authService from "./auth.service.js";

// The SAME words for a new email and for an email that already has an account.
const CHECK_EMAIL_MESSAGE =
  "If this is a new account, you can log in now. Email verification is not required to shop.";

// The SAME words whether or not the email has an account.
const RESET_LINK_MESSAGE =
  "If an account exists for that email, we have sent a link to reset the password.";

export const login: RequestHandler = async (req, res) => {
  const input = validateInput(loginBodySchema, req.body);
  const session = await authService.login(input);

  setRefreshCookie(res, session.refreshToken);
  res.set("Cache-Control", "no-store"); // tokens must never be cached

  // The refresh token goes in the cookie only, never in the JSON.
  const body: LoginResult = {
    accessToken: session.accessToken,
    user: session.user,
  };
  res.json(body);
};

export const refresh: RequestHandler = async (req, res) => {
  const token = readRefreshCookie(req);
  if (token === null) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  const result = await authService.refresh(token);

  setRefreshCookie(res, result.refreshToken); // the NEW cookie replaces the old one
  res.set("Cache-Control", "no-store");
  res.json({ accessToken: result.accessToken });
};

export const logout: RequestHandler = async (req, res) => {
  await authService.logout(readRefreshCookie(req));
  clearRefreshCookie(res);
  res.status(204).end();
};

export const me: RequestHandler = async (req, res) => {
  // requireAuth always sets req.user before we get here. This check is for TypeScript
  // and for safety if someone forgets to attach requireAuth to the route.
  if (req.user === undefined) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }
  const user = await authService.getMe(req.user.id);
  res.json(user);
};

// 202 Accepted = "we received it and are working on it". It is also the honest answer,
// because the email is sent separately.
export const register: RequestHandler = async (req, res) => {
  const input = validateInput(registerBodySchema, req.body);
  await authService.register(input);
  res.status(202).json({ message: CHECK_EMAIL_MESSAGE });
};

export const verifyEmail: RequestHandler = async (req, res) => {
  const { token } = validateInput(verifyEmailBodySchema, req.body);
  await authService.verifyEmail(token);
  res.json({ verified: true });
};

export const resendVerification: RequestHandler = async (req, res) => {
  const { email } = validateInput(resendVerificationBodySchema, req.body);
  await authService.resendVerification(email);
  res.status(202).json({ message: CHECK_EMAIL_MESSAGE });
};

export const forgotPassword: RequestHandler = async (req, res) => {
  const { email } = validateInput(forgotPasswordBodySchema, req.body);
  await authService.forgotPassword(email);
  res.status(202).json({ message: RESET_LINK_MESSAGE });
};

export const resetPassword: RequestHandler = async (req, res) => {
  const { token, password } = validateInput(resetPasswordBodySchema, req.body);
  await authService.resetPassword(token, password);
  res.set("Cache-Control", "no-store");
  res.json({ reset: true });
};
