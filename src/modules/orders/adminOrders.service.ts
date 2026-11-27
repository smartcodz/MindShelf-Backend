import { withTransaction } from "../../db/transaction.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { canMoveOrder } from "../../lib/orderTransitions.js";
import type { AdminOrder, AdminOrderSummary } from "../../types/order.js";
import * as expiryRepository from "./orderExpiry.repository.js";
import * as adminOrdersRepository from "./adminOrders.repository.js";
import type {
  AdminListOrdersQuery,
  UpdateOrderStatusBody,
  VerifyPaymentBody,
} from "./adminOrders.schemas.js";

function orderNotFound(): AppError {
  return new AppError(404, "ORDER_NOT_FOUND", "We could not find that order.");
}

// Postgres code 23505 = unique violation. We only need to know "a duplicate happened":
// the only unique rule this insert can hit, apart from the pre-check, is the bank reference.
function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

export interface AdminOrdersPage {
  items: AdminOrderSummary[];
  total: number;
}

export async function listOrders(
  query: AdminListOrdersQuery,
): Promise<AdminOrdersPage> {
  const filters = {
    status: query.status ?? null,
    branchId: query.branchId ?? null,
    reference: query.reference ?? null,
  };

  const [total, items] = await Promise.all([
    adminOrdersRepository.count(filters),
    adminOrdersRepository.findPage(
      filters,
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ),
  ]);

  return { items, total };
}

export async function getOrder(id: number): Promise<AdminOrder> {
  const order = await adminOrdersRepository.findById(id);
  if (order === null) {
    throw orderNotFound();
  }
  return order;
}

// An admin saw the transfer in the bank app. This is the ONLY way an order becomes "paid".
export async function verifyPayment(
  orderId: number,
  adminId: number,
  input: VerifyPaymentBody,
): Promise<AdminOrder> {
  try {
    await withTransaction(async (client) => {
      // 1. Lock the order. From now on nobody (not even the expiry sweep) can change it.
      const order = await adminOrdersRepository.lockOrder(client, orderId);
      if (order === null) {
        throw orderNotFound();
      }

      // 2. Re-check the status UNDER the lock. A cancelled or already paid order is refused.
      if (order.status !== "pending_payment") {
        throw new AppError(
          409,
          "ORDER_NOT_PAYABLE",
          "This order is not waiting for payment, so a payment cannot be recorded.",
        );
      }

      // 3. The money must match the order exactly.
      if (input.amount !== order.total) {
        throw new AppError(
          409,
          "AMOUNT_MISMATCH",
          `The amount must equal the order total of ₦${order.total}.`,
        );
      }

      // 4. One bank transfer can pay only one order.
      if (
        await adminOrdersRepository.bankReferenceExists(
          client,
          input.bankReference,
        )
      ) {
        throw new AppError(
          409,
          "BANK_REFERENCE_ALREADY_USED",
          "That bank reference has already been recorded.",
        );
      }

      // 5. Record the proof, then move the order, then write the history.
      await adminOrdersRepository.insertVerifiedPayment(
        client,
        orderId,
        adminId,
        input.amount,
        input.bankReference,
        input.note === undefined || input.note === "" ? null : input.note,
      );
      await adminOrdersRepository.setStatus(client, orderId, "paid");
      await adminOrdersRepository.insertHistory(
        client,
        orderId,
        "paid",
        adminId,
      );
    });
  } catch (error) {
    // Two admins used the same reference at the same moment: the database rule caught it.
    // The transaction was rolled back, so nothing was half saved.
    if (isDuplicateKey(error)) {
      throw new AppError(
        409,
        "BANK_REFERENCE_ALREADY_USED",
        "That bank reference has already been recorded.",
      );
    }
    throw error;
  }

  // Ids only, no personal data in the log.
  logger.info({ orderId, adminId }, "Payment verified");

  return getOrder(orderId);
}

// ready_for_pickup, collected or cancelled. (paid is refused by the schema and by the table.)
export async function changeStatus(
  orderId: number,
  adminId: number,
  input: UpdateOrderStatusBody,
): Promise<AdminOrder> {
  const target = input.status;

  await withTransaction(async (client) => {
    const order = await adminOrdersRepository.lockOrder(client, orderId);
    if (order === null) {
      throw orderNotFound();
    }

    if (order.status === "pending_payment" && target !== "cancelled") {
      throw new AppError(
        409,
        "PAYMENT_REQUIRED",
        "Verify the payment first. An unpaid order cannot be prepared or collected.",
      );
    }

    if (!canMoveOrder(order.status, target)) {
      throw new AppError(
        409,
        "INVALID_STATUS_CHANGE",
        `An order that is ${order.status} cannot be changed to ${target}.`,
      );
    }

    if (target === "cancelled") {
      // Same order as the expiry sweep: the order is locked, then the books in id order.
      const lines = await expiryRepository.sumItemsByProduct(client, [orderId]);
      await expiryRepository.lockProductRows(
        client,
        lines.map((line) => line.productId),
      );
      await expiryRepository.restoreStock(client, lines);
    }

    await adminOrdersRepository.setStatus(client, orderId, target);
    await adminOrdersRepository.insertHistory(client, orderId, target, adminId);
  });

  logger.info({ orderId, adminId, status: target }, "Order status changed");

  return getOrder(orderId);
}
