import { pool } from "../../db/pool.js";
import type {
  Product,
  ProductFilters,
  ProductPaging,
} from "../../types/product.js";

// The ONLY file in this module that contains SQL.
// rating::float8 turns Postgres `numeric` into a normal decimal, so JSON gets 4.7 and not "4.7".

// In a LIKE search, % and _ are wildcards and \ is the escape character.
// We escape what the visitor typed, so searching for "50%" means exactly "50%".
function toLikePattern(search: string | null): string | null {
  if (search === null) {
    return null;
  }
  return `%${search.replace(/[\\%_]/g, "\\$&")}%`;
}

export async function findActive(
  filters: ProductFilters,
  paging: ProductPaging,
): Promise<Product[]> {
  // Every filter is "ignored when NULL". LIMIT NULL means "no limit" in Postgres.
  const result = await pool.query<Product>(
    `SELECT id, name, price, category, image, description, rating::float8 AS rating, stock
     FROM products
     WHERE is_active = true
       AND ($1::text IS NULL OR name ILIKE $1 OR description ILIKE $1)
       AND ($2::text IS NULL OR category = $2)
     ORDER BY id
     LIMIT $3 OFFSET $4`,
    [
      toLikePattern(filters.search),
      filters.category,
      paging.limit,
      paging.offset,
    ],
  );
  return result.rows;
}

// How many books match, ignoring paging. count(*) is a bigint, which pg returns as a string, so we cast to int.
export async function countActive(filters: ProductFilters): Promise<number> {
  const result = await pool.query<{ total: number }>(
    `SELECT count(*)::int AS total
     FROM products
     WHERE is_active = true
       AND ($1::text IS NULL OR name ILIKE $1 OR description ILIKE $1)
       AND ($2::text IS NULL OR category = $2)`,
    [toLikePattern(filters.search), filters.category],
  );
  return result.rows[0]?.total ?? 0;
}

export async function findActiveById(id: number): Promise<Product | null> {
  const result = await pool.query<Product>(
    `SELECT id, name, price, category, image, description, rating::float8 AS rating, stock
     FROM products
     WHERE id = $1 AND is_active = true`,
    [id],
  );
  return result.rows[0] ?? null;
}
