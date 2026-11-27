import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  branchIdParamsSchema,
  listBranchesQuerySchema,
} from "./branches.schemas.js";
import * as branchesService from "./branches.service.js";

export const listBranches: RequestHandler = async (req, res) => {
  validateInput(listBranchesQuerySchema, req.query);
  const branches = await branchesService.listBranches();
  res.json(branches);
};

export const getBranch: RequestHandler = async (req, res) => {
  const { id } = validateInput(branchIdParamsSchema, req.params);
  const branch = await branchesService.getBranch(id);
  res.json(branch);
};
