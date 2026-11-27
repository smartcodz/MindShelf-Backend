import { pool } from "../../db/pool.js";
import type { Branch } from "../../types/branch.js";

// The ONLY file in this module with SQL.
// Double quotes keep the camelCase names ("addressLine"); without them Postgres lower-cases them.
const COLUMNS = `id, name,
  address_line AS "addressLine",
  city, state, phone, email,
  opening_hours AS "openingHours"`;

// Hidden (inactive) branches never leave this file.
export async function findActive(): Promise<Branch[]> {
  const result = await pool.query<Branch>(
    `SELECT ${COLUMNS}
     FROM branches
     WHERE is_active = true
     ORDER BY id`,
  );
  return result.rows;
}

export async function findActiveById(id: number): Promise<Branch | null> {
  const result = await pool.query<Branch>(
    `SELECT ${COLUMNS}
     FROM branches
     WHERE id = $1 AND is_active = true`,
    [id],
  );
  return result.rows[0] ?? null;
}
