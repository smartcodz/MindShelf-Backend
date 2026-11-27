import { withTransaction } from "../../db/transaction.js";
import { isUniqueViolation } from "../../lib/dbErrors.js";
import { AppError } from "../../lib/errors.js";
import type { AdminBranch } from "../../types/branch.js";
import type {
  CreateBranchBody,
  UpdateBranchBody,
} from "./adminBranches.schemas.js";
import * as adminBranchesRepository from "./adminBranches.repository.js";

// The unique index from migration 004 (one name per branch, ignoring upper and lower case).
const NAME_CONSTRAINT = "branches_name_uniq";

function nameTaken(): AppError {
  return new AppError(
    409,
    "BRANCH_NAME_TAKEN",
    "A branch with this name already exists.",
  );
}

export function listAdminBranches(): Promise<AdminBranch[]> {
  return adminBranchesRepository.findAll();
}

export async function createBranch(
  input: CreateBranchBody,
): Promise<AdminBranch> {
  try {
    return await adminBranchesRepository.insert(input, input.isActive ?? true);
  } catch (error) {
    if (isUniqueViolation(error, NAME_CONSTRAINT)) {
      throw nameTaken();
    }
    throw error;
  }
}

export async function updateBranch(
  id: number,
  changes: UpdateBranchBody,
): Promise<AdminBranch> {
  try {
    return await withTransaction(async (client) => {
      // Customers need at least one branch to pick. So the last active branch cannot be hidden.
      if (changes.isActive === false) {
        const activeIds = await adminBranchesRepository.lockActiveIds(client);

        if (activeIds.length === 1 && activeIds[0] === id) {
          throw new AppError(
            409,
            "LAST_ACTIVE_BRANCH",
            "At least one branch must stay active. Add or activate another branch first.",
          );
        }
      }

      const updated = await adminBranchesRepository.update(client, id, changes);

      if (updated === null) {
        throw new AppError(404, "NOT_FOUND", "We could not find that branch.");
      }

      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error, NAME_CONSTRAINT)) {
      throw nameTaken();
    }
    throw error;
  }
}
