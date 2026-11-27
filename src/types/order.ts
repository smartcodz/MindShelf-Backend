import type { Branch } from "./branch.js";

// The only allowed order statuses. `as const` makes TypeScript treat them as exact words,
// not just "some strings", so a typo like "shiped" becomes a compile error.
// The same words are in the database CHECK (migration 006).
export const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "ready_for_pickup",
  "collected",
  "cancelled",
] as const;

// Turns the list above into the type "pending_payment" | "paid" | "ready_for_pickup" | ...
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// What a customer sees as "payment status". It is worked out from the order status,
// so there is no second column that could disagree with it.
export type PaymentState = "unpaid" | "paid" | "cancelled";
export type FulfillmentMethod = "branch_pickup" | "waybill";

// The customer details we keep on an order. They are a SNAPSHOT of the account at order time.
// Optional fields come back as "" (never null), which is what the React app expects.
export interface OrderCustomer {
  fullName: string;
  whatsappNumber: string; // +234XXXXXXXXXX
  email: string;
  notes: string;
}

// One line of an order. name and unitPrice are a SNAPSHOT from the moment of the order.
export interface OrderLine {
  productId: number;
  name: string;
  unitPrice: number; // whole naira
  quantity: number;
  lineTotal: number; // unitPrice * quantity, calculated by the server
}

export interface Order {
  id: number;
  reference: string; // MS-YYMMDD-NNNN
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillmentMethod: FulfillmentMethod;
  total: number; // whole naira, calculated by the server
  customer: OrderCustomer;
  branch: Branch; // the pickup branch
  items: OrderLine[];
  createdAt: string; // ISO date and time
  expiresAt: string; // ISO date and time: an unpaid order is cancelled after this moment
}

// One page of the order's diary: "it became <status> at <time>".
// There is no "changedBy" on purpose: staff ids are private.
// (Step 3 uses this for the customer's order page.)
export interface OrderStatusChange {
  status: OrderStatus;
  changedAt: string; // ISO date and time
}
// One row of the "My orders" list. No id, no customer details: it is the customer's own list.
export interface OrderSummary {
  reference: string;
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  itemCount: number; // total number of copies in the order
  branchName: string;
  createdAt: string; // ISO date and time
  expiresAt: string | null; // only while the order is pending_payment, otherwise null
}

// One order seen by its owner. No id and no "changedBy" on purpose.
export interface AccountOrder {
  reference: string;
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  notes: string;
  branch: Branch; // the pickup branch
  items: OrderLine[];
  history: OrderStatusChange[]; // oldest first
  createdAt: string; // ISO date and time
  expiresAt: string | null; // only while the order is pending_payment, otherwise null
  paidAt: string | null; // when an admin verified the payment, otherwise null
}
// ---------- Admin views (they include ids: only admins see these) ----------

export interface AdminOrderCustomer {
  name: string;
  email: string;
  phoneNumber: string | null;
}

// One row of the admin order list.
export interface AdminOrderSummary {
  id: number;
  reference: string;
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  itemCount: number;
  itemNames: string[];
  branchName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  createdAt: string; // ISO date and time
  expiresAt: string | null; // only while the order is pending_payment
}

// changedBy: the id of the person who made the change. null means the system (automatic expiry).
export interface AdminOrderStatusChange {
  status: OrderStatus;
  changedAt: string;
  changedBy: number | null;
}

// The verified bank transfer that paid an order.
export interface AdminPayment {
  method: string;
  amount: number;
  bankReference: string;
  verifiedAt: string;
  verifiedBy: number | null;
  note: string;
}

export interface AdminOrder {
  id: number;
  reference: string;
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillmentMethod: FulfillmentMethod;
  total: number;
  notes: string;
  customer: AdminOrderCustomer;
  branch: Branch;
  items: OrderLine[];
  history: AdminOrderStatusChange[]; // oldest first
  payment: AdminPayment | null;
  createdAt: string;
  expiresAt: string | null;
}
