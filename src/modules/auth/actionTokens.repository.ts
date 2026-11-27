import { pool } from "../../db/pool.js";
import type { ActionTokenPurpose } from "../../types/auth.js";

// The ONLY file with SQL for the user_action_tokens table.
// Every function receives the HASH of the token. The real token never reaches the database.

// Who just had their password reset. The service uses it to send the "password changed" email.
export interface PasswordResetUser {
  id: number;
  email: string;
  fullName: string;
}

export async function insert(
  userId: number,
  purpose: ActionTokenPurpose,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await pool.query(
    `INSERT INTO user_action_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, purpose, tokenHash, expiresAt],
  );
}

// When we send a NEW link, the older unused links of the same kind stop working.
// Only the newest email is valid, which is what people expect.
export async function invalidateOpen(
  userId: number,
  purpose: ActionTokenPurpose,
): Promise<void> {
  await pool.query(
    `UPDATE user_action_tokens
     SET used_at = now()
     WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose],
  );
}

// ONE statement does both jobs: "use up the token" and "mark the user verified".
// The first part (WITH used AS ...) only changes a token that is unused and not expired.
// If it changed one, the second part marks that token's owner as verified.
// Both happen together or not at all. Returns false when the token is unknown, used or expired.
export async function verifyEmailWithToken(
  tokenHash: string,
): Promise<boolean> {
  const result = await pool.query(
    `WITH used AS (
       UPDATE user_action_tokens
       SET used_at = now()
       WHERE token_hash = $1
         AND purpose = 'email_verification'
         AND used_at IS NULL
         AND expires_at > now()
       RETURNING user_id
     )
     UPDATE users
     SET email_verified_at = COALESCE(email_verified_at, now()),
         updated_at = now()
     WHERE id IN (SELECT user_id FROM used) AND is_active = true
     RETURNING id`,
    [tokenHash],
  );
  return (result.rowCount ?? 0) > 0;
}

// ONE statement, four jobs. They all happen, or none of them does:
//  1. use up the reset token (only if unused and not expired),
//  2. save the new password hash for its owner,
//  3. DELETE every refresh token of that user (every device is signed out),
//  4. cancel the other unused reset links of that user.
// We DELETE the refresh tokens instead of marking them "revoked", so an old phone trying to
// refresh later is simply refused. It does not trigger the stolen-token alarm, which would
// also sign out the device the customer logs in on next.
// Returns the user, or null when the token is unknown, used or expired.
export async function resetPasswordWithToken(
  tokenHash: string,
  newPasswordHash: string,
): Promise<PasswordResetUser | null> {
  const result = await pool.query<PasswordResetUser>(
    `WITH used AS (
       UPDATE user_action_tokens
       SET used_at = now()
       WHERE token_hash = $1
         AND purpose = 'password_reset'
         AND used_at IS NULL
         AND expires_at > now()
       RETURNING user_id
     ),
     changed AS (
       UPDATE users
       SET password_hash = $2, updated_at = now()
       WHERE id IN (SELECT user_id FROM used) AND is_active = true
       RETURNING id, email, full_name
     ),
     ended_sessions AS (
       DELETE FROM refresh_tokens
       WHERE user_id IN (SELECT id FROM changed)
       RETURNING id
     ),
     other_links AS (
       UPDATE user_action_tokens
       SET used_at = now()
       WHERE user_id IN (SELECT id FROM changed)
         AND purpose = 'password_reset'
         AND used_at IS NULL
         AND token_hash <> $1
       RETURNING id
     )
     SELECT id, email, full_name AS "fullName" FROM changed`,
    [tokenHash, newPasswordHash],
  );
  return result.rows[0] ?? null;
}
