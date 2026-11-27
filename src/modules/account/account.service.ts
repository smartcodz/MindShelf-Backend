import { AppError } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import type { AuthUser } from "../../types/auth.js";
import * as authRepository from "../auth/auth.repository.js";
import * as authService from "../auth/auth.service.js";
import * as accountRepository from "./account.repository.js";
import type {
  ChangePasswordBody,
  UpdateProfileBody,
} from "./account.schemas.js";

function notLoggedIn(): AppError {
  return new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
}

export async function getProfile(userId: number): Promise<AuthUser> {
  return authService.getMe(userId);
}

export async function updateProfile(
  userId: number,
  input: UpdateProfileBody,
): Promise<AuthUser> {
  const updated = await accountRepository.updateProfile(
    userId,
    input.fullName ?? null,
    input.phoneNumber ?? null,
  );

  // The token was valid, but the account was removed or switched off since then.
  if (updated === null) {
    throw notLoggedIn();
  }
  return updated;
}

// Returns the refresh token of the NEW session for this device. Every other device is signed out.
export async function changePassword(
  userId: number,
  input: ChangePasswordBody,
): Promise<string> {
  const user = await authRepository.findActiveByIdWithPassword(userId);
  if (user === null) {
    throw notLoggedIn();
  }

  const currentIsCorrect = await verifyPassword(
    input.currentPassword,
    user.passwordHash,
  );
  // A 400, not a 401: a 401 would make the React app think the session ended and try to refresh.
  if (!currentIsCorrect) {
    throw new AppError(
      400,
      "INVALID_CURRENT_PASSWORD",
      "Your current password is not correct.",
    );
  }

  const newPasswordHash = await hashPassword(input.password);
  const changed = await accountRepository.changePasswordAndEndSessions(
    userId,
    newPasswordHash,
  );
  if (!changed) {
    throw notLoggedIn();
  }

  await authService.sendPasswordChangedNotice(user);

  // All old sessions are gone, so this device gets a brand new one.
  return authService.startRefreshSession(userId);
}
