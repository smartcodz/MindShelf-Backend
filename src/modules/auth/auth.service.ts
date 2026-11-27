import { env } from "../../config/env.js";
import {
  generateActionToken,
  hashActionToken,
} from "../../lib/actionTokens.js";
import { isUniqueViolation } from "../../lib/dbErrors.js";
import {
  alreadyRegisteredEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from "../../lib/emailTemplates.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { getMailer } from "../../lib/mailer.js";
import {
  burnPasswordCheck,
  hashPassword,
  verifyPassword,
} from "../../lib/password.js";
import {
  generateRefreshToken,
  hashRefreshToken,
} from "../../lib/refreshToken.js";
import { signAccessToken } from "../../lib/tokens.js";
import type { AuthSession, AuthUser, RefreshResult } from "../../types/auth.js";
import * as actionTokensRepository from "./actionTokens.repository.js";
import type { LoginBody, RegisterBody } from "./auth.schemas.js";
import * as authRepository from "./auth.repository.js";
import * as refreshTokensRepository from "./refreshTokens.repository.js";

const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

// If a cancelled card is shown again within this time, we treat it as an honest double click
// (two browser tabs, or React running an effect twice in development), not as theft.
const REUSE_GRACE_MS = 10_000;

// ONE message for every kind of login failure. If we said "no such email", a stranger
// could use the login form to find out which emails belong to admins.
function invalidCredentials(): AppError {
  return new AppError(
    401,
    "UNAUTHENTICATED",
    "Email or password is incorrect.",
  );
}

// ONE message for every refresh failure too: missing, unknown, expired or reused.
function sessionExpired(): AppError {
  return new AppError(
    401,
    "UNAUTHENTICATED",
    "Your session has expired. Please log in again.",
  );
}

// Makes a new random card, saves only its hash, and returns the real value for the cookie.
// Exported because "change password" gives the current device a fresh session.
export async function startRefreshSession(userId: number): Promise<string> {
  const token = generateRefreshToken();
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * ONE_DAY_MS,
  );
  await refreshTokensRepository.insert(
    userId,
    hashRefreshToken(token),
    expiresAt,
  );
  return token;
}

export async function login(input: LoginBody): Promise<AuthSession> {
  const user = await authRepository.findActiveByEmail(input.email);

  if (user === null) {
    await burnPasswordCheck(input.password); // same waiting time as a wrong password
    throw invalidCredentials();
  }

  const passwordIsCorrect = await verifyPassword(
    input.password,
    user.passwordHash,
  );
  if (!passwordIsCorrect) {
    throw invalidCredentials();
  }

  // We build the safe user by hand, so passwordHash can never leak by accident.
  // An unverified customer may log in. Placing orders will need a verified email (Part 9).
  return {
    accessToken: signAccessToken({ id: user.id, role: user.role }),
    refreshToken: await startRefreshSession(user.id),
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: user.emailVerified,
      phoneNumber: user.phoneNumber,
    },
  };
}

// When a token cannot be used, decide whether it looks like theft.
async function checkForReuse(tokenHash: string): Promise<void> {
  const record = await refreshTokensRepository.findByHash(tokenHash);

  // Unknown token, or a token that is merely expired: nothing to do.
  if (record === null || record.revokedAt === null) {
    return;
  }

  // A card that was cancelled a while ago is being shown again. Someone copied it.
  // We cancel every card of this user, so the thief AND the real user must log in again.
  if (Date.now() - record.revokedAt.getTime() > REUSE_GRACE_MS) {
    await refreshTokensRepository.revokeAllForUser(record.userId);
  }
}

// Rotation: the old token is used up and a brand new one is issued.
export async function refresh(token: string): Promise<RefreshResult> {
  const tokenHash = hashRefreshToken(token);
  const userId = await refreshTokensRepository.consume(tokenHash);

  if (userId === null) {
    await checkForReuse(tokenHash);
    throw sessionExpired();
  }

  const user = await authRepository.findActiveById(userId);

  // The account was removed or switched off since the last login.
  if (user === null) {
    await refreshTokensRepository.revokeAllForUser(userId);
    throw sessionExpired();
  }

  return {
    accessToken: signAccessToken({ id: user.id, role: user.role }),
    refreshToken: await startRefreshSession(user.id),
  };
}

// Logging out twice, or without a cookie, is not an error.
export async function logout(token: string | null): Promise<void> {
  if (token !== null) {
    await refreshTokensRepository.revokeByHash(hashRefreshToken(token));
  }
}

export async function getMe(userId: number): Promise<AuthUser> {
  const user = await authRepository.findActiveById(userId);

  // The token was valid, but the account was removed or switched off since then.
  if (user === null) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  return user;
}

// ---------- Registration and email verification ----------

// Creates a fresh secret link and emails it. Older unused links stop working.
async function sendVerificationEmail(user: {
  id: number;
  email: string;
  fullName: string;
}): Promise<void> {
  await actionTokensRepository.invalidateOpen(user.id, "email_verification");

  const token = generateActionToken();
  const expiresAt = new Date(
    Date.now() + env.EMAIL_VERIFICATION_TTL_HOURS * ONE_HOUR_MS,
  );
  await actionTokensRepository.insert(
    user.id,
    "email_verification",
    hashActionToken(token),
    expiresAt,
  );

  // The link is built from our own setting. It never uses anything from the request.
  const link = `${env.APP_BASE_URL}/verify-email?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to: user.email,
    ...verificationEmail({
      fullName: user.fullName,
      link,
      ttlHours: env.EMAIL_VERIFICATION_TTL_HOURS,
    }),
  });
}

// Someone registered with an email that already has an account.
// The website says nothing different. The real owner gets an email instead.
async function handleExistingAccount(email: string): Promise<void> {
  const existing = await authRepository.findByEmail(email);

  // A switched-off account: stay silent.
  if (existing === null || !existing.isActive) {
    return;
  }

  // Never verified (for example the first email got lost): send a fresh link.
  if (!existing.emailVerified) {
    await sendVerificationEmail(existing);
    return;
  }

  await getMailer().send({
    to: existing.email,
    ...alreadyRegisteredEmail({
      fullName: existing.fullName,
      loginUrl: `${env.APP_BASE_URL}/login`,
    }),
  });
}

// The controller answers the SAME message whatever happens in here,
// so a stranger cannot use this form to find out which emails have accounts.
export async function register(input: RegisterBody): Promise<void> {
  // Hash FIRST, even if the email turns out to exist. Both cases then take about the same time.
  const passwordHash = await hashPassword(input.password);

  let created: { id: number };
  try {
    created = await authRepository.insertCustomer({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      phoneNumber: input.phoneNumber,
    });
  } catch (error) {
    // The unique index caught a duplicate email. This is also safe if two people register at once.
    if (isUniqueViolation(error, "users_email_uniq")) {
      await handleExistingAccount(input.email);
      return;
    }
    throw error;
  }

  await sendVerificationEmail({
    id: created.id,
    email: input.email,
    fullName: input.fullName,
  });
}

// Unknown, used and expired tokens all get the same answer.
export async function verifyEmail(token: string): Promise<void> {
  const verified = await actionTokensRepository.verifyEmailWithToken(
    hashActionToken(token),
  );

  if (!verified) {
    throw new AppError(
      400,
      "INVALID_TOKEN",
      "This link is not valid or has expired. Please ask for a new one.",
    );
  }
}

// Same answer whether or not the email exists or is already verified.
export async function resendVerification(email: string): Promise<void> {
  const user = await authRepository.findByEmail(email);

  if (user === null || !user.isActive || user.emailVerified) {
    return;
  }

  await sendVerificationEmail(user);
}

// ---------- Forgot and reset password ----------

// The "your password was changed" email is a courtesy and an alarm bell.
// If sending it fails, the password change itself already happened, so we only log the problem.
export async function sendPasswordChangedNotice(user: {
  email: string;
  fullName: string;
}): Promise<void> {
  try {
    await getMailer().send({
      to: user.email,
      ...passwordChangedEmail({
        fullName: user.fullName,
        forgotPasswordUrl: `${env.APP_BASE_URL}/forgot-password`,
      }),
    });
  } catch (err) {
    logger.error({ err }, "Could not send the password changed email");
  }
}

// The controller answers the SAME message whatever happens in here.
export async function forgotPassword(email: string): Promise<void> {
  const user = await authRepository.findByEmail(email);

  // Unknown email or switched-off account: stay silent.
  if (user === null || !user.isActive) {
    return;
  }

  // Only the newest reset link works.
  await actionTokensRepository.invalidateOpen(user.id, "password_reset");

  const token = generateActionToken();
  const expiresAt = new Date(
    Date.now() + env.PASSWORD_RESET_TTL_MINUTES * ONE_MINUTE_MS,
  );
  await actionTokensRepository.insert(
    user.id,
    "password_reset",
    hashActionToken(token),
    expiresAt,
  );

  // Built from our own setting, never from request headers.
  const link = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to: user.email,
    ...passwordResetEmail({
      fullName: user.fullName,
      link,
      ttlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
    }),
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<void> {
  const newPasswordHash = await hashPassword(newPassword);

  const user = await actionTokensRepository.resetPasswordWithToken(
    hashActionToken(token),
    newPasswordHash,
  );

  // Unknown, used and expired tokens all get the same answer.
  if (user === null) {
    throw new AppError(
      400,
      "INVALID_TOKEN",
      "This link is not valid or has expired. Please ask for a new one.",
    );
  }

  await sendPasswordChangedNotice(user);
}
