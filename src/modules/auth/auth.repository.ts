import { pool } from "../../db/pool.js";
import type {
  AuthUser,
  ExistingUser,
  NewCustomer,
  UserWithPassword,
} from "../../types/auth.js";

// The ONLY file in this module that contains SQL for the users table.
// The quoted aliases ("fullName") turn snake_case columns into the camelCase the API uses.
// email_verified_at IS NOT NULL turns "a date or nothing" into a simple true or false.

export async function findActiveByEmail(
  email: string,
): Promise<UserWithPassword | null> {
  const result = await pool.query<UserWithPassword>(
    `SELECT id, email, full_name AS "fullName", role,
            email_verified_at IS NOT NULL AS "emailVerified",
            phone_number AS "phoneNumber",
            password_hash AS "passwordHash"
     FROM users
     WHERE lower(email) = lower($1) AND is_active = true`,
    [email],
  );
  return result.rows[0] ?? null;
}

export async function findActiveById(id: number): Promise<AuthUser | null> {
  const result = await pool.query<AuthUser>(
    `SELECT id, email, full_name AS "fullName", role,
            email_verified_at IS NOT NULL AS "emailVerified",
            phone_number AS "phoneNumber"
     FROM users
     WHERE id = $1 AND is_active = true`,
    [id],
  );
  return result.rows[0] ?? null;
}

// Same as findActiveById, but also returns the password hash.
// Only used to check the CURRENT password when someone changes it.
export async function findActiveByIdWithPassword(
  id: number,
): Promise<UserWithPassword | null> {
  const result = await pool.query<UserWithPassword>(
    `SELECT id, email, full_name AS "fullName", role,
            email_verified_at IS NOT NULL AS "emailVerified",
            phone_number AS "phoneNumber",
            password_hash AS "passwordHash"
     FROM users
     WHERE id = $1 AND is_active = true`,
    [id],
  );
  return result.rows[0] ?? null;
}

// Used when someone registers with an email that may already exist.
// Unlike findActiveByEmail, it also finds switched-off accounts, so we can stay silent about them.
export async function findByEmail(email: string): Promise<ExistingUser | null> {
  const result = await pool.query<ExistingUser>(
    `SELECT id, email, full_name AS "fullName", is_active AS "isActive",
            email_verified_at IS NOT NULL AS "emailVerified"
     FROM users
     WHERE lower(email) = lower($1)`,
    [email],
  );
  return result.rows[0] ?? null;
}

// Creates a customer. If the email is already used, Postgres raises error 23505
// on the unique index users_email_uniq, and the service handles it.
export async function insertCustomer(
  customer: NewCustomer,
): Promise<{ id: number }> {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO users (email, password_hash, full_name, phone_number, role)
     VALUES ($1, $2, $3, $4, 'customer')
     RETURNING id`,
    [
      customer.email,
      customer.passwordHash,
      customer.fullName,
      customer.phoneNumber,
    ],
  );

  const created = result.rows[0];
  if (created === undefined) {
    throw new Error("INSERT INTO users returned no row.");
  }
  return created;
}
