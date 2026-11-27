import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";
import * as authService from "../modules/auth/auth.service.js";
import { requireAuth } from "./requireAuth.js";
import { requireRole } from "./requireRole.js";

// requireRole trusts the token, and a token stays valid for up to 15 minutes.
// For admin actions we ALSO ask the database: is this account still active, and still an admin?
// getMe already answers 401 when the account was removed or switched off.
const requireActiveAdmin: RequestHandler = async (req, _res, next) => {
  if (req.user === undefined) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  const user = await authService.getMe(req.user.id);

  if (user.role !== "admin") {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to do that.",
    );
  }

  next();
};

// Use it on any admin route. The ... spreads the three guards in order:
//   router.post("/", ...requireAdmin, handler);
// 1. requireAuth        -> a valid access token?   (401 if not)
// 2. requireRole(admin) -> does the token say admin? (403 if not)
// 3. requireActiveAdmin -> does the database agree? (401 or 403 if not)
export const requireAdmin: RequestHandler[] = [
  requireAuth,
  requireRole("admin"),
  requireActiveAdmin,
];
