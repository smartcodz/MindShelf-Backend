import { AppError } from "../../lib/errors.js";
import type { Branch } from "../../types/branch.js";
import * as branchesRepository from "./branches.repository.js";

export function listBranches(): Promise<Branch[]> {
  return branchesRepository.findActive();
}

export async function getBranch(id: number): Promise<Branch> {
  const branch = await branchesRepository.findActiveById(id);

  if (branch === null) {
    throw new AppError(404, "NOT_FOUND", "We could not find that branch.");
  }

  return branch;
}
