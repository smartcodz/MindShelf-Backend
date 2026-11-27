import { pool } from "../../db/pool.js";
import type {
  AdminProduct,
  CreateProductInput,
  Product,
  ProductFilters,
  ProductPaging,
  UpdateProductInput,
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

// ---------- Public reads (active books only) ----------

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

// ---------- Admin reads (hidden books included) ----------

export async function findAdmin(
  filters: ProductFilters,
  paging: ProductPaging,
): Promise<AdminProduct[]> {
  const result = await pool.query<AdminProduct>(
    `SELECT id, name, price, category, image, description, rating::float8 AS rating, stock,
            is_active AS "isActive"
     FROM products
     WHERE ($1::text IS NULL OR name ILIKE $1 OR description ILIKE $1)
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

export async function countAdmin(filters: ProductFilters): Promise<number> {
  const result = await pool.query<{ total: number }>(
    `SELECT count(*)::int AS total
     FROM products
     WHERE ($1::text IS NULL OR name ILIKE $1 OR description ILIKE $1)
       AND ($2::text IS NULL OR category = $2)`,
    [toLikePattern(filters.search), filters.category],
  );
  return result.rows[0]?.total ?? 0;
}

// ---------- Admin writes ----------

export async function insert(input: CreateProductInput): Promise<AdminProduct> {
  const result = await pool.query<AdminProduct>(
    `INSERT INTO products (name, price, category, image, description, rating, stock)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, name, price, category, image, description, rating::float8 AS rating, stock,
               is_active AS "isActive"`,
    [
      input.name,
      input.price,
      input.category,
      input.image,
      input.description,
      input.rating,
      input.stock,
    ],
  );

  const created = result.rows[0];
  if (created === undefined) {
    throw new Error("INSERT INTO products returned no row.");
  }
  return created;
}

// ONE statement changes only the fields that were sent.
// COALESCE($2, name) means "use $2, or keep the current name if $2 is NULL".
// None of these columns can be NULL, so NULL safely means "not sent".
// Works on hidden books too, so an admin can edit them or bring them back.
// Returns null when no book has this id.
export async function update(
  id: number,
  changes: UpdateProductInput,
): Promise<AdminProduct | null> {
  const result = await pool.query<AdminProduct>(
    `UPDATE products SET
       name        = COALESCE($2, name),
       price       = COALESCE($3, price),
       category    = COALESCE($4, category),
       image       = COALESCE($5, image),
       description = COALESCE($6, description),
       rating      = COALESCE($7, rating),
       stock       = COALESCE($8, stock),
       is_active   = COALESCE($9, is_active),
       updated_at  = now()
     WHERE id = $1
     RETURNING id, name, price, category, image, description, rating::float8 AS rating, stock,
               is_active AS "isActive"`,
    [
      id,
      changes.name ?? null,
      changes.price ?? null,
      changes.category ?? null,
      changes.image ?? null,
      changes.description ?? null,
      changes.rating ?? null,
      changes.stock ?? null,
      changes.isActive ?? null,
    ],
  );
  return result.rows[0] ?? null;
}

// Soft delete: the book stays in the table (old orders will point to it), it is only hidden.
// Returns false when no book has this id. Hiding a book that is already hidden is fine.
export async function hide(id: number): Promise<boolean> {
  const result = await pool.query(
    `UPDATE products SET is_active = false, updated_at = now() WHERE id = $1`,
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}
