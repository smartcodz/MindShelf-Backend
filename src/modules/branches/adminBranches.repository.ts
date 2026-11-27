import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import type { AdminBranch } from "../../types/branch.js";
import type {
  CreateBranchBody,
  UpdateBranchBody,
} from "./adminBranches.schemas.js";

// The ONLY file in the admin branches module with SQL.
const ADMIN_COLUMNS = `id, name,
  address_line AS "addressLine",
  city, state, phone, email,
  opening_hours AS "openingHours",
  is_active AS "isActive"`;

// ---------- Read ----------

// Every branch, hidden ones included.
export async function findAll(): Promise<AdminBranch[]> {
  const result = await pool.query<AdminBranch>(
    `SELECT ${ADMIN_COLUMNS}
     FROM branches
     ORDER BY id`,
  );
  return result.rows;
}

// ---------- Write ----------

export async function insert(
  input: CreateBranchBody,
  isActive: boolean,
): Promise<AdminBranch> {
  const result = await pool.query<AdminBranch>(
    `INSERT INTO branches
       (name, address_line, city, state, phone, email, opening_hours, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${ADMIN_COLUMNS}`,
    [
      input.name,
      input.addressLine,
      input.city,
      input.state,
      input.phone,
      input.email ?? null,
      input.openingHours,
      isActive,
    ],
  );

  const created = result.rows[0];
  if (created === undefined) {
    throw new Error("INSERT INTO branches returned no row.");
  }
  return created;
}

// Reads the ids of all active branches AND locks those rows until COMMIT.
// While we hold the lock, another admin who tries to deactivate a branch waits,
// so two admins can never deactivate the last two branches at the same time.
export async function lockActiveIds(client: PoolClient): Promise<number[]> {
  const result = await client.query<{ id: number }>(
    `SELECT id FROM branches WHERE is_active = true FOR UPDATE`,
  );
  return result.rows.map((row) => row.id);
}

// ONE statement changes only the fields that were sent.
// COALESCE($2, name) means "use $2, or keep the current value if $2 is NULL".
// That works for every column except email, because email CAN be NULL:
// there we need to tell "not sent" from "set to nothing", so a separate true/false flag ($10) says
// whether an email was sent at all.
// Returns null when no branch has this id.
export async function update(
  client: PoolClient,
  id: number,
  changes: UpdateBranchBody,
): Promise<AdminBranch | null> {
  const result = await client.query<AdminBranch>(
    `UPDATE branches SET
       name          = COALESCE($2, name),
       address_line  = COALESCE($3, address_line),
       city          = COALESCE($4, city),
       state         = COALESCE($5, state),
       phone         = COALESCE($6, phone),
       opening_hours = COALESCE($7, opening_hours),
       is_active     = COALESCE($8, is_active),
       email         = CASE WHEN $9::boolean THEN $10::text ELSE email END,
       updated_at    = now()
     WHERE id = $1
     RETURNING ${ADMIN_COLUMNS}`,
    [
      id,
      changes.name ?? null,
      changes.addressLine ?? null,
      changes.city ?? null,
      changes.state ?? null,
      changes.phone ?? null,
      changes.openingHours ?? null,
      changes.isActive ?? null,
      changes.email !== undefined,
      changes.email ?? null,
    ],
  );
  return result.rows[0] ?? null;
}
