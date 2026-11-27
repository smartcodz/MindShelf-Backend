import type { PoolClient } from "pg";

// The ONLY file with SQL for the automatic expiry. Every function receives the
// transaction's `client`, because the whole batch is one all-or-nothing unit.

export interface ProductQuantity {
  productId: number;
  quantity: number;
}

// Finds a batch of orders that waited too long, and locks them.
// SKIP LOCKED: an order that someone else is working on right now (for example an admin
// verifying its payment) is left alone, and the next sweep picks it up if it is still unpaid.
// The partial index orders_pending_expiry_idx makes this lookup cheap.
export async function lockExpiredOrderIds(
  client: PoolClient,
  limit: number,
): Promise<number[]> {
  const result = await client.query<{ id: number }>(
    `SELECT id
     FROM orders
     WHERE status = 'pending_payment' AND expires_at <= now()
     ORDER BY expires_at, id
     LIMIT $1
     FOR UPDATE SKIP LOCKED`,
    [limit],
  );
  return result.rows.map((row) => row.id);
}

// How many copies of each book these orders hold. ORDER BY keeps the same product order
// that POST /orders uses when it locks books.
export async function sumItemsByProduct(
  client: PoolClient,
  orderIds: number[],
): Promise<ProductQuantity[]> {
  const result = await client.query<ProductQuantity>(
    `SELECT product_id AS "productId", SUM(quantity)::int AS quantity
     FROM order_items
     WHERE order_id = ANY($1::int[])
     GROUP BY product_id
     ORDER BY product_id`,
    [orderIds],
  );
  return result.rows;
}

// Locks the book rows in id order (the same order everyone uses), so two transactions
// can never wait for each other in a circle. Hidden books are included on purpose:
// their stock must be restored too.
export async function lockProductRows(
  client: PoolClient,
  productIds: number[],
): Promise<void> {
  await client.query(
    `SELECT id
     FROM products
     WHERE id = ANY($1::int[])
     ORDER BY id
     FOR UPDATE`,
    [productIds],
  );
}

// Puts the books back on the shelf with ONE statement.
export async function restoreStock(
  client: PoolClient,
  lines: ProductQuantity[],
): Promise<void> {
  if (lines.length === 0) return;

  const result = await client.query(
    `UPDATE products AS p
     SET stock = p.stock + v.quantity, updated_at = now()
     FROM unnest($1::int[], $2::int[]) AS v(id, quantity)
     WHERE p.id = v.id`,
    [lines.map((line) => line.productId), lines.map((line) => line.quantity)],
  );

  if (result.rowCount !== lines.length) {
    throw new Error("Stock restore changed an unexpected number of products.");
  }
}

// The orders are locked and were pending a moment ago. The status check is a second safety net:
// if the count is not what we expect, we throw and the whole batch rolls back.
export async function cancelOrders(
  client: PoolClient,
  orderIds: number[],
): Promise<void> {
  const result = await client.query(
    `UPDATE orders
     SET status = 'cancelled', updated_at = now()
     WHERE id = ANY($1::int[]) AND status = 'pending_payment'`,
    [orderIds],
  );

  if (result.rowCount !== orderIds.length) {
    throw new Error("Order cancel changed an unexpected number of orders.");
  }
}

// changed_by is NULL: the system did this, not a person.
export async function insertCancelledHistory(
  client: PoolClient,
  orderIds: number[],
): Promise<void> {
  await client.query(
    `INSERT INTO order_status_history (order_id, status, changed_by)
     SELECT unnest($1::int[]), 'cancelled', NULL`,
    [orderIds],
  );
}
