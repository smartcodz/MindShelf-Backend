import type { RequestHandler } from "express";
import { AppError } from "../lib/errors.js";
import type { UserRole } from "../types/auth.js";

// Use AFTER requireAuth: router.use(requireAuth, requireRole("admin"));
// 401 = "we do not know who you are". 403 = "we know you, but you may not do this".
export function requireRole(role: UserRole): RequestHandler {
  return (req, _res, next) => {
    if (req.user === undefined) {
      throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
    }
    if (req.user.role !== role) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to do that.",
      );
    }
    next();
  };
}
