import { Router } from "express";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import {
  createBranch,
  listAdminBranches,
  updateBranch,
} from "./adminBranches.controller.js";

// Mounted at /api/v1/admin/branches. Every route here is admin only.
// There is no DELETE on purpose: a branch is hidden with isActive false, never erased.
export const adminBranchesRouter = Router();

adminBranchesRouter.use(...requireAdmin);

adminBranchesRouter.get("/", listAdminBranches);
adminBranchesRouter.post("/", createBranch);
adminBranchesRouter.patch("/:id", updateBranch);
