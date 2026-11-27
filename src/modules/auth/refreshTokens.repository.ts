import { pool } from "../../db/pool.js";
import type { RefreshTokenRecord } from "../../types/auth.js";

// The ONLY file with SQL for the refresh_tokens table.
// Every function receives the HASH of the token. The real token never reaches the database.

export async function insert(
  userId: number,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt],
  );
}

// "Use up" a token in ONE statement: it only works if the token is not revoked and not expired.
// Because it is one atomic UPDATE, two requests with the same token cannot both succeed.
// Returns the owner's id, or null if the token cannot be used.
export async function consume(tokenHash: string): Promise<number | null> {
  const result = await pool.query<{ userId: number }>(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING user_id AS "userId"`,
    [tokenHash],
  );
  return result.rows[0]?.userId ?? null;
}

export async function findByHash(
  tokenHash: string,
): Promise<RefreshTokenRecord | null> {
  const result = await pool.query<RefreshTokenRecord>(
    `SELECT id, user_id AS "userId", revoked_at AS "revokedAt"
     FROM refresh_tokens
     WHERE token_hash = $1`,
    [tokenHash],
  );
  return result.rows[0] ?? null;
}

export async function revokeByHash(tokenHash: string): Promise<void> {
  await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash],
  );
}

// "Log out everywhere": cancel every active card of one user.
export async function revokeAllForUser(userId: number): Promise<void> {
  await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
}
