import type { PoolClient } from "pg";
import { getPaymentState } from "../../lib/orderStatus.js";
import type { UserRole } from "../../types/auth.js";
import type { Branch } from "../../types/branch.js";
import type { FulfillmentMethod, Order, OrderLine, OrderStatus } from "../../types/order.js";

// The functions here receive the transaction's `client`, never the shared pool,
// so everything an order needs happens inside ONE transaction.

export interface LockedProduct {
  id: number;
  name: string;
  price: number;
  stock: number;
}

// The customer, as the database sees them right now (and locked until our transaction ends).
export interface LockedOwner {
  id: number;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
}

export interface InsertedOrder {
  id: number;
  reference: string;
  createdAt: string; // ISO text
  expiresAt: string; // ISO text
}

// ---------- Branch columns, shared by two queries ----------
// Prefixed names ("branchName") keep them apart from the order's own columns in one row.
export const BRANCH_SELECT = `b.id AS "branchId",
       b.name AS "branchName",
       b.address_line AS "branchAddressLine",
       b.city AS "branchCity",
       b.state AS "branchState",
       b.phone AS "branchPhone",
       b.email AS "branchEmail",
       b.opening_hours AS "branchOpeningHours"`;

export interface BranchRow {
  branchId: number;
  branchName: string;
  branchAddressLine: string;
  branchCity: string;
  branchState: string;
  branchPhone: string;
  branchEmail: Branch["email"];
  branchOpeningHours: string;
}

export function toBranch(row: BranchRow): Branch {
  return {
    id: row.branchId,
    name: row.branchName,
    addressLine: row.branchAddressLine,
    city: row.branchCity,
    state: row.branchState,
    phone: row.branchPhone,
    email: row.branchEmail,
    openingHours: row.branchOpeningHours,
  };
}

// Locks the customer's row. NO KEY UPDATE lets other tables keep pointing at this user
// (for example a login creating a refresh token) while two ORDERS of the same customer
// still wait for each other. That is what makes the "max open orders" rule race-proof.
export async function lockOwner(
  client: PoolClient,
  userId: number,
): Promise<LockedOwner | null> {
  const result = await client.query<LockedOwner>(
    `SELECT id, email,
            full_name AS "fullName",
            phone_number AS "phoneNumber",
            role,
            is_active AS "isActive",
            email_verified_at IS NOT NULL AS "emailVerified"
     FROM users
     WHERE id = $1
     FOR NO KEY UPDATE`,
    [userId],
  );
  return result.rows[0] ?? null;
}

// The pickup branch. Hidden (inactive) branches are not returned. FOR SHARE: an admin who
// deactivates this branch right now waits until our order is saved.
export async function lockActiveBranch(
  client: PoolClient,
  branchId: number,
): Promise<Branch | null> {
  const result = await client.query<BranchRow>(
    `SELECT ${BRANCH_SELECT}
     FROM branches b
     WHERE b.id = $1 AND b.is_active = true
     FOR SHARE OF b`,
    [branchId],
  );
  const row = result.rows[0];
  return row === undefined ? null : toBranch(row);
}

// How many orders of this customer wait for payment. The customer's row is already locked,
// so nobody else can add one while we count.
export async function countOpenUnpaidOrders(
  client: PoolClient,
  userId: number,
): Promise<number> {
  const result = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM orders
     WHERE user_id = $1 AND status = 'pending_payment'`,
    [userId],
  );
  return result.rows[0]?.count ?? 0;
}

// Locks the rows of the books we are about to sell. Anyone else who wants the same
// rows waits until our transaction ends. ORDER BY id keeps the locking order the same
// for everybody, which prevents deadlocks. Hidden (inactive) books are not returned.
export async function lockProducts(
  client: PoolClient,
  productIds: number[],
): Promise<LockedProduct[]> {
  const result = await client.query<LockedProduct>(
    `SELECT id, name, price, stock
     FROM products
     WHERE id = ANY($1::int[]) AND is_active = true
     ORDER BY id
     FOR UPDATE`,
    [productIds],
  );
  return result.rows;
}

// Takes the stock for every line with ONE statement.
// The rows are already locked, so the CHECK (stock >= 0) is only a safety net here.
export async function decrementStock(
  client: PoolClient,
  lines: OrderLine[],
): Promise<void> {
  const result = await client.query(
    `UPDATE products AS p
     SET stock = p.stock - v.quantity, updated_at = now()
     FROM unnest($1::int[], $2::int[]) AS v(id, quantity)
     WHERE p.id = v.id`,
    [lines.map((line) => line.productId), lines.map((line) => line.quantity)],
  );

  if (result.rowCount !== lines.length) {
    throw new Error("Stock update changed an unexpected number of products.");
  }
}

interface InsertedOrderRow {
  id: number;
  reference: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface NewOrder {
  fulfillmentMethod: FulfillmentMethod;
  reference: string;
  idempotencyKey: string;
  userId: number;
  branchId: number;
  // The snapshot of the account at order time.
  customerName: string;
  whatsappNumber: string;
  email: string;
  notes: string;
  total: number;
  expiryHours: number;
}

// Returns the saved order, or null when this reference already exists.
// ON CONFLICT DO NOTHING does not break the transaction, so the service can simply ask again
// with a new reference. (A normal duplicate error would abort the whole transaction.)
// The expiry is worked out by the database: now() is the same moment as created_at.
export async function insertOrder(
  client: PoolClient,
  order: NewOrder,
): Promise<InsertedOrder | null> {
  const result = await client.query<InsertedOrderRow>(
    `INSERT INTO orders
       (reference, idempotency_key, user_id, branch_id,
        customer_name, whatsapp_number, email, notes, total, expires_at, fulfillment_method)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + make_interval(hours => $10::int), $11)
     ON CONFLICT (reference) DO NOTHING
     RETURNING id, reference,
               created_at AS "createdAt",
               expires_at AS "expiresAt"`,
    [
      order.reference,
      order.idempotencyKey,
      order.userId,
      order.branchId,
      order.customerName,
      order.whatsappNumber,
      order.email,
      order.notes === "" ? null : order.notes,
      order.total,
      order.expiryHours,
      order.fulfillmentMethod,
    ],
  );

  const row = result.rows[0];
  if (row === undefined) {
    return null;
  }
  return {
    id: row.id,
    reference: row.reference,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

// All the lines in ONE statement. name and unitPrice are the snapshot from this moment.
export async function insertOrderItems(
  client: PoolClient,
  orderId: number,
  lines: OrderLine[],
): Promise<void> {
  await client.query(
    `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
     SELECT $1::int, v.product_id, v.product_name, v.unit_price, v.quantity, v.line_total
     FROM unnest($2::int[], $3::text[], $4::int[], $5::int[], $6::int[])
       AS v(product_id, product_name, unit_price, quantity, line_total)`,
    [
      orderId,
      lines.map((line) => line.productId),
      lines.map((line) => line.name),
      lines.map((line) => line.unitPrice),
      lines.map((line) => line.quantity),
      lines.map((line) => line.lineTotal),
    ],
  );
}

export async function insertStatusHistory(
  client: PoolClient,
  orderId: number,
  status: OrderStatus,
  changedBy: number | null,
): Promise<void> {
  await client.query(
    `INSERT INTO order_status_history (order_id, status, changed_by) VALUES ($1, $2, $3)`,
    [orderId, status, changedBy],
  );
}

// What pg really gives us: email and notes can be null, the dates are Date objects.
interface OrderRow extends BranchRow {
  id: number;
  reference: string;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  customerName: string;
  whatsappNumber: string;
  email: string | null;
  notes: string | null;
  total: number;
  createdAt: Date;
  expiresAt: Date;
}

// Used for the idempotent replay: loads a finished order by its key, but ONLY if it
// belongs to this customer. Someone else's key never returns someone else's order.
export async function findOrderByUserAndKey(
  client: PoolClient,
  userId: number,
  idempotencyKey: string,
): Promise<Order | null> {
  const orderResult = await client.query<OrderRow>(
    `SELECT o.id, o.reference, o.status, o.fulfillment_method AS "fulfillmentMethod",
            o.customer_name AS "customerName",
            o.whatsapp_number AS "whatsappNumber",
            o.email, o.notes, o.total,
            o.created_at AS "createdAt",
            o.expires_at AS "expiresAt",
            ${BRANCH_SELECT}
     FROM orders o
     JOIN branches b ON b.id = o.branch_id
     WHERE o.user_id = $1 AND o.idempotency_key = $2`,
    [userId, idempotencyKey],
  );

  const row = orderResult.rows[0];
  if (row === undefined) {
    return null;
  }

  const itemsResult = await client.query<OrderLine>(
    `SELECT product_id AS "productId",
            product_name AS name,
            unit_price AS "unitPrice",
            quantity,
            line_total AS "lineTotal"
     FROM order_items
     WHERE order_id = $1
     ORDER BY id`,
    [row.id],
  );

  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    fulfillmentMethod: row.fulfillmentMethod,
    paymentState: getPaymentState(row.status),
    total: row.total,
    customer: {
      fullName: row.customerName,
      whatsappNumber: row.whatsappNumber,
      email: row.email ?? "",
      notes: row.notes ?? "",
    },
    branch: toBranch(row),
    items: itemsResult.rows,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}
