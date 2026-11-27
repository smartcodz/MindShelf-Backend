import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  createBranchBodySchema,
  updateBranchBodySchema,
} from "./adminBranches.schemas.js";
import * as adminBranchesService from "./adminBranches.service.js";
import {
  branchIdParamsSchema,
  listBranchesQuerySchema,
} from "./branches.schemas.js";

// Speaks HTTP only. The routes put ...requireAdmin in front of all of these.

export const listAdminBranches: RequestHandler = async (req, res) => {
  validateInput(listBranchesQuerySchema, req.query);
  const branches = await adminBranchesService.listAdminBranches();
  res.json(branches);
};

export const createBranch: RequestHandler = async (req, res) => {
  const input = validateInput(createBranchBodySchema, req.body);
  const branch = await adminBranchesService.createBranch(input);
  res.status(201).json(branch);
};

export const updateBranch: RequestHandler = async (req, res) => {
  const { id } = validateInput(branchIdParamsSchema, req.params);
  const changes = validateInput(updateBranchBodySchema, req.body);
  const branch = await adminBranchesService.updateBranch(id, changes);
  res.json(branch);
};
