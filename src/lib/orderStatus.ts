import type { OrderStatus, PaymentState } from "../types/order.js";
import { AppError } from "./errors.js";

// The whole status machine in one place. Read it as: "from this status, you may go to ...".
// An empty list means the status is final.
const ALLOWED_NEXT: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending_payment: ["paid", "cancelled"],
  paid: ["ready_for_pickup", "cancelled"],
  ready_for_pickup: ["collected", "cancelled"],
  collected: [],
  cancelled: [],
};

// Friendly words for screens and emails.
export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  pending_payment: "Awaiting payment",
  paid: "Paid",
  ready_for_pickup: "Ready for pickup",
  collected: "Collected",
  cancelled: "Cancelled",
};

export function getAllowedNext(from: OrderStatus): readonly OrderStatus[] {
  return ALLOWED_NEXT[from];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_NEXT[from].includes(to);
}

export function isFinalStatus(status: OrderStatus): boolean {
  return ALLOWED_NEXT[status].length === 0;
}

// Cancelling an order puts the reserved books back on the shelf.
export function restoresStock(to: OrderStatus): boolean {
  return to === "cancelled";
}

// An order may become "paid" ONLY when an admin has verified a real payment.
export function requiresVerifiedPayment(to: OrderStatus): boolean {
  return to === "paid";
}

// What the customer sees as the payment status. Cancelled stays "cancelled":
// if money was already received, you refund it outside the site.
export function getPaymentState(status: OrderStatus): PaymentState {
  switch (status) {
    case "pending_payment":
      return "unpaid";
    case "cancelled":
      return "cancelled";
    case "paid":
    case "ready_for_pickup":
    case "collected":
      return "paid";
  }
}

function phrase(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status].toLowerCase();
}

// Used by the service before it changes a status. A bad move becomes a 409.
// The payment verification (Step 4) uses THIS one for pending_payment -> paid.
export function assertCanTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      `An order that is ${phrase(from)} cannot be changed to ${phrase(to)}.`,
    );
  }
}

// Used by the admin "change status" endpoint. Same rules, and it refuses "paid":
// a status button must never be a way to skip the payment check.
export function assertCanChangeStatusByHand(
  from: OrderStatus,
  to: OrderStatus,
): void {
  assertCanTransition(from, to);

  if (requiresVerifiedPayment(to)) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      "An order becomes paid only when a payment is verified. Record the bank transfer instead.",
    );
  }
}
