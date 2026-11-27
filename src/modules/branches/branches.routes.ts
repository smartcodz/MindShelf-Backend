import { Router } from "express";
import { getBranch, listBranches } from "./branches.controller.js";

// Mounted at /api/v1/branches. Public: anyone can read.
export const branchesRouter = Router();

branchesRouter.get("/", listBranches);
branchesRouter.get("/:id", getBranch);
