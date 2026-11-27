import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import { getPaymentState } from "../../lib/orderStatus.js";
import type {
  AdminOrder,
  AdminOrderStatusChange,
  AdminOrderSummary,
  AdminPayment,
  FulfillmentMethod,
  OrderLine,
  OrderStatus,
} from "../../types/order.js";
import { BRANCH_SELECT, toBranch } from "./orders.repository.js";
import type { BranchRow } from "./orders.repository.js";

// The ONLY file of the admin orders module with SQL.

export interface AdminOrderFilters {
  status: OrderStatus | null;
  branchId: number | null;
  reference: string | null;
}

export interface LockedOrder {
  id: number;
  status: OrderStatus;
  total: number;
}

// Every filter is "ignored when NULL". strpos = "contains", with no wildcard characters to escape.
const FILTER_WHERE = `($1::text IS NULL OR o.status = $1)
  AND ($2::int IS NULL OR o.branch_id = $2)
  AND ($3::text IS NULL OR strpos(o.reference, $3) > 0)`;

function visibleExpiry(status: OrderStatus, expiresAt: Date): string | null {
  return status === "pending_payment" ? expiresAt.toISOString() : null;
}

// ---------- Read ----------

export async function count(filters: AdminOrderFilters): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM orders o WHERE ${FILTER_WHERE}`,
    [filters.status, filters.branchId, filters.reference],
  );
  return result.rows[0]?.count ?? 0;
}

interface SummaryRow {
  id: number;
  reference: string;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  itemCount: number;
  itemNames: string[];
  branchName: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export async function findPage(
  filters: AdminOrderFilters,
  limit: number,
  offset: number,
): Promise<AdminOrderSummary[]> {
  const result = await pool.query<SummaryRow>(
    `SELECT o.id, o.reference, o.status, o.fulfillment_method AS "fulfillmentMethod", o.total,
            o.created_at AS "createdAt",
            o.expires_at AS "expiresAt",
            b.name AS "branchName",
            u.full_name AS "customerName",
            u.email AS "customerEmail",
            o.whatsapp_number AS "customerPhone",
            COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.id), 0)::int AS "itemCount"
            , COALESCE((SELECT array_agg(oi.product_name || ' × ' || oi.quantity::text ORDER BY oi.id) FROM order_items oi WHERE oi.order_id = o.id), ARRAY[]::text[]) AS "itemNames"
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN users u ON u.id = o.user_id
     WHERE ${FILTER_WHERE}
     ORDER BY o.created_at DESC, o.id DESC
     LIMIT $4 OFFSET $5`,
    [filters.status, filters.branchId, filters.reference, limit, offset],
  );

  return result.rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    status: row.status,
    fulfillmentMethod: row.fulfillmentMethod,
    paymentState: getPaymentState(row.status),
    total: row.total,
    itemCount: row.itemCount,
    itemNames: row.itemNames,
    branchName: row.branchName,
    customerName: row.customerName ?? "",
    customerEmail: row.customerEmail ?? "",
    customerPhone: row.customerPhone,
    createdAt: row.createdAt.toISOString(),
    expiresAt: visibleExpiry(row.status, row.expiresAt),
  }));
}

interface DetailRow extends BranchRow {
  id: number;
  reference: string;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  notes: string | null;
  total: number;
  createdAt: Date;
  expiresAt: Date;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
}

interface HistoryRow {
  status: OrderStatus;
  changedAt: Date;
  changedBy: number | null;
}

interface PaymentRow {
  method: string;
  amount: number;
  bankReference: string;
  verifiedAt: Date;
  verifiedBy: number | null;
  note: string | null;
}

export async function findById(id: number): Promise<AdminOrder | null> {
  const orderResult = await pool.query<DetailRow>(
    `SELECT o.id, o.reference, o.status, o.fulfillment_method AS "fulfillmentMethod", o.notes, o.total,
            o.created_at AS "createdAt",
            o.expires_at AS "expiresAt",
            u.full_name AS "customerName",
            u.email AS "customerEmail",
            o.whatsapp_number AS "customerPhone",
            ${BRANCH_SELECT}
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     LEFT JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [id],
  );

  const row = orderResult.rows[0];
  if (row === undefined) {
    return null;
  }

  const [itemsResult, historyResult, paymentResult] = await Promise.all([
    pool.query<OrderLine>(
      `SELECT product_id AS "productId",
              product_name AS name,
              unit_price AS "unitPrice",
              quantity,
              line_total AS "lineTotal"
       FROM order_items
       WHERE order_id = $1
       ORDER BY id`,
      [id],
    ),
    pool.query<HistoryRow>(
      `SELECT status, changed_at AS "changedAt", changed_by AS "changedBy"
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY changed_at, id`,
      [id],
    ),
    // The database allows only one verified payment per order, so this is zero or one row.
    pool.query<PaymentRow>(
      `SELECT method, amount,
              external_reference AS "bankReference",
              verified_at AS "verifiedAt",
              verified_by AS "verifiedBy",
              note
       FROM payments
       WHERE order_id = $1 AND status = 'verified'`,
      [id],
    ),
  ]);

  const history: AdminOrderStatusChange[] = historyResult.rows.map((entry) => ({
    status: entry.status,
    changedAt: entry.changedAt.toISOString(),
    changedBy: entry.changedBy,
  }));

  const paymentRow = paymentResult.rows[0];
  const payment: AdminPayment | null =
    paymentRow === undefined
      ? null
      : {
          method: paymentRow.method,
          amount: paymentRow.amount,
          bankReference: paymentRow.bankReference,
          verifiedAt: paymentRow.verifiedAt.toISOString(),
          verifiedBy: paymentRow.verifiedBy,
          note: paymentRow.note ?? "",
        };

  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    fulfillmentMethod: row.fulfillmentMethod,
    paymentState: getPaymentState(row.status),
    total: row.total,
    notes: row.notes ?? "",
    customer: {
      name: row.customerName ?? "",
      email: row.customerEmail ?? "",
      phoneNumber: row.customerPhone,
    },
    branch: toBranch(row),
    items: itemsResult.rows,
    history,
    payment,
    createdAt: row.createdAt.toISOString(),
    expiresAt: visibleExpiry(row.status, row.expiresAt),
  };
}

// ---------- Write (these receive the transaction's client) ----------

// Locks the order row and reads the facts we decide with. Returns null when it does not exist.
export async function lockOrder(
  client: PoolClient,
  id: number,
): Promise<LockedOrder | null> {
  const result = await client.query<LockedOrder>(
    `SELECT id, status, total FROM orders WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function bankReferenceExists(
  client: PoolClient,
  bankReference: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM payments
          WHERE method = 'bank_transfer' AND lower(external_reference) = lower($1)`,
    [bankReference],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function insertVerifiedPayment(
  client: PoolClient,
  orderId: number,
  adminId: number,
  amount: number,
  bankReference: string,
  note: string | null,
): Promise<void> {
  await client.query(
    `INSERT INTO payments
       (order_id, method, amount, status, external_reference, verified_by, verified_at, note)
     VALUES ($1, 'bank_transfer', $2, 'verified', $3, $4, now(), $5)`,
    [orderId, amount, bankReference, adminId, note],
  );
}

// The order is locked and its status was just checked. The count check is a second safety net.
export async function setStatus(
  client: PoolClient,
  orderId: number,
  status: OrderStatus,
): Promise<void> {
  const result = await client.query(
    `UPDATE orders SET status = $2, updated_at = now() WHERE id = $1`,
    [orderId, status],
  );
  if (result.rowCount !== 1) {
    throw new Error(
      "Order status update changed an unexpected number of orders.",
    );
  }
}

export async function insertHistory(
  client: PoolClient,
  orderId: number,
  status: OrderStatus,
  changedBy: number,
): Promise<void> {
  await client.query(
    `INSERT INTO order_status_history (order_id, status, changed_by)
     VALUES ($1, $2, $3)`,
    [orderId, status, changedBy],
  );
}
