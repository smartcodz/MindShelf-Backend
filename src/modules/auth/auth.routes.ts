import { Router } from "express";
import {
  forgotPasswordEmailLimiter,
  forgotPasswordLimiter,
  loginEmailLimiter,
  loginLimiter,
  registerEmailLimiter,
  registerLimiter,
  resendEmailLimiter,
  resendVerificationLimiter,
  resetPasswordLimiter,
  verifyEmailLimiter,
} from "../../middleware/rateLimiters.js";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requireTrustedOrigin } from "../../middleware/requireTrustedOrigin.js";
import {
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "./auth.controller.js";

export const authRouter = Router();

// Paths are relative to where the router is mounted (/api/v1/auth).
// Order matters: cheap limiters first, then the handler (bcrypt, database, email).
authRouter.post("/login", loginLimiter, loginEmailLimiter, login);
authRouter.post("/refresh", requireTrustedOrigin, refresh);
authRouter.post("/logout", requireTrustedOrigin, logout);
authRouter.get("/me", requireAuth, me);

// Customer accounts. These do not use the refresh cookie, so they do not need the Origin check.
authRouter.post(
  "/register",
  registerLimiter,
  registerEmailLimiter,
  register,
);
authRouter.post("/verify-email", verifyEmailLimiter, verifyEmail);
authRouter.post(
  "/resend-verification",
  resendVerificationLimiter,
  resendEmailLimiter,
  resendVerification,
);
authRouter.post(
  "/forgot-password",
  forgotPasswordLimiter,
  forgotPasswordEmailLimiter,
  forgotPassword,
);
authRouter.post("/reset-password", resetPasswordLimiter, resetPassword);
