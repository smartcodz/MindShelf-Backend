import { pool } from "../../db/pool.js";
import type { AuthUser } from "../../types/auth.js";

// SQL for "my own account". Every function receives the user id from the verified token.

// COALESCE keeps the old value when we pass null ("not changing this field").
export async function updateProfile(
  userId: number,
  fullName: string | null,
  phoneNumber: string | null,
): Promise<AuthUser | null> {
  const result = await pool.query<AuthUser>(
    `UPDATE users
     SET full_name = COALESCE($2, full_name),
         phone_number = COALESCE($3, phone_number),
         updated_at = now()
     WHERE id = $1 AND is_active = true
     RETURNING id, email, full_name AS "fullName", role,
               email_verified_at IS NOT NULL AS "emailVerified",
               phone_number AS "phoneNumber"`,
    [userId, fullName, phoneNumber],
  );
  return result.rows[0] ?? null;
}

// Saves the new password and signs out every device in ONE statement.
// (Refresh tokens are deleted, not marked revoked. See actionTokens.repository.ts for why.)
// Returns false when the account no longer exists or is switched off.
export async function changePasswordAndEndSessions(
  userId: number,
  newPasswordHash: string,
): Promise<boolean> {
  const result = await pool.query(
    `WITH changed AS (
       UPDATE users
       SET password_hash = $2, updated_at = now()
       WHERE id = $1 AND is_active = true
       RETURNING id
     ),
     ended_sessions AS (
       DELETE FROM refresh_tokens
       WHERE user_id IN (SELECT id FROM changed)
       RETURNING id
     )
     SELECT id FROM changed`,
    [userId, newPasswordHash],
  );
  return (result.rowCount ?? 0) > 0;
}
