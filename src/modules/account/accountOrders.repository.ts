import { pool } from "../../db/pool.js";
import { getPaymentState } from "../../lib/orderStatus.js";
import type {
  AccountOrder,
  FulfillmentMethod,
  OrderLine,
  OrderStatus,
  OrderStatusChange,
  OrderSummary,
} from "../../types/order.js";
import { BRANCH_SELECT, toBranch } from "../orders/orders.repository.js";
import type { BranchRow } from "../orders/orders.repository.js";

// The ONLY file in this module with SQL for "my orders".
// RULE: every query here has `user_id = $1` in its WHERE. The owner is part of the question,
// so there is no way to load someone else's order and "forget" to compare.

// The expiry time only means something while the order waits for payment.
function visibleExpiry(status: OrderStatus, expiresAt: Date): string | null {
  return status === "pending_payment" ? expiresAt.toISOString() : null;
}

export async function countByUser(userId: number): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0]?.count ?? 0;
}

interface SummaryRow {
  reference: string;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  itemCount: number;
  branchName: string;
  createdAt: Date;
  expiresAt: Date;
}

// Newest first. `id` breaks a tie between two orders made in the same moment.
// The index orders_user_created_idx (user_id, created_at DESC) serves this query.
export async function findPageByUser(
  userId: number,
  limit: number,
  offset: number,
): Promise<OrderSummary[]> {
  const result = await pool.query<SummaryRow>(
    `SELECT o.reference, o.status, o.fulfillment_method AS "fulfillmentMethod", o.total,
            o.created_at AS "createdAt",
            o.expires_at AS "expiresAt",
            b.name AS "branchName",
            COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.id), 0)::int AS "itemCount"
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );

  return result.rows.map((row) => ({
    reference: row.reference,
    status: row.status,
    fulfillmentMethod: row.fulfillmentMethod,
    paymentState: getPaymentState(row.status),
    total: row.total,
    itemCount: row.itemCount,
    branchName: row.branchName,
    createdAt: row.createdAt.toISOString(),
    expiresAt: visibleExpiry(row.status, row.expiresAt),
  }));
}

// `id` is used inside this file to load the lines and the history. It is never sent out.
interface DetailRow extends BranchRow {
  id: number;
  reference: string;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  notes: string | null;
  total: number;
  createdAt: Date;
  expiresAt: Date;
  paidAt: Date | null;
}

interface HistoryRow {
  status: OrderStatus;
  changedAt: Date;
}

// ONE query finds the order by owner AND reference. For a miss there is only one outcome: no row.
// So "not yours" and "does not exist" cannot behave differently (not in the answer, not in speed).
// The LEFT JOIN returns at most one payment row: the database allows only one verified payment per order.
export async function findOneByUserAndReference(
  userId: number,
  reference: string,
): Promise<AccountOrder | null> {
  const orderResult = await pool.query<DetailRow>(
    `SELECT o.id, o.reference, o.status, o.fulfillment_method AS "fulfillmentMethod", o.notes, o.total,
            o.created_at AS "createdAt",
            o.expires_at AS "expiresAt",
            pay.verified_at AS "paidAt",
            ${BRANCH_SELECT}
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN payments pay ON pay.order_id = o.id AND pay.status = 'verified'
     WHERE o.user_id = $1 AND o.reference = $2`,
    [userId, reference],
  );

  const row = orderResult.rows[0];
  if (row === undefined) {
    return null;
  }

  // The lines and the history do not depend on each other, so we ask for both together.
  const [itemsResult, historyResult] = await Promise.all([
    pool.query<OrderLine>(
      `SELECT product_id AS "productId",
              product_name AS name,
              unit_price AS "unitPrice",
              quantity,
              line_total AS "lineTotal"
       FROM order_items
       WHERE order_id = $1
       ORDER BY id`,
      [row.id],
    ),
    // Oldest first. Two rows written in one transaction share the same changed_at
    // (now() is the START of the transaction), so `id` breaks the tie.
    pool.query<HistoryRow>(
      `SELECT status, changed_at AS "changedAt"
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY changed_at, id`,
      [row.id],
    ),
  ]);

  const history: OrderStatusChange[] = historyResult.rows.map((entry) => ({
    status: entry.status,
    changedAt: entry.changedAt.toISOString(),
  }));

  return {
    reference: row.reference,
    status: row.status,
    fulfillmentMethod: row.fulfillmentMethod,
    paymentState: getPaymentState(row.status),
    total: row.total,
    notes: row.notes ?? "",
    branch: toBranch(row),
    items: itemsResult.rows,
    history,
    createdAt: row.createdAt.toISOString(),
    expiresAt: visibleExpiry(row.status, row.expiresAt),
    paidAt: row.paidAt === null ? null : row.paidAt.toISOString(),
  };
}
