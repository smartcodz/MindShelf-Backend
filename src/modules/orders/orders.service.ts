import { env } from "../../config/env.js";
import { withTransaction } from "../../db/transaction.js";
import { todayInLagos } from "../../lib/dates.js";
import { isUniqueViolation } from "../../lib/dbErrors.js";
import { AppError } from "../../lib/errors.js";
import { generateOrderReference } from "../../lib/orderRef.js";
import { getPaymentState } from "../../lib/orderStatus.js";
import type { Order, OrderLine, OrderStatus } from "../../types/order.js";
import { runExpirySweep } from "./orderExpiry.service.js";
import * as ordersRepository from "./orders.repository.js";
import type { InsertedOrder } from "./orders.repository.js";
import type { CreateOrderInput } from "./orders.schemas.js";

// The unique index on (user_id, idempotency_key) from migration 006.
const IDEMPOTENCY_CONSTRAINT = "orders_user_idempotency_uniq";
const MAX_REFERENCE_ATTEMPTS = 5;
const MAX_TOTAL = 2_147_483_647; // the biggest number a Postgres integer can hold

export interface CreateOrderResult {
  order: Order;
  replayed: boolean; // true when we returned an order that already existed
}

interface StockProblem {
  path: string;
  message: string;
}

function stockMessage(name: string, stock: number): string {
  if (stock === 0) {
    return `"${name}" is out of stock.`;
  }
  return `Only ${stock} ${stock === 1 ? "copy" : "copies"} of "${name}" left.`;
}

// `userId` comes from the verified access token (req.user.id), NEVER from the request body.
// Everything else we need to know about the customer is read from the database below.
export async function createOrder(
  userId: number,
  input: CreateOrderInput,
  idempotencyKey: string,
): Promise<CreateOrderResult> {
  // Before anything else: cancel unpaid orders that already expired, so their books are
  // back on the shelf and they do not count against this customer's limit.
  // It never throws: if it fails, we simply carry on with the order.
  await runExpirySweep();

  try {
    return await withTransaction(async (client): Promise<CreateOrderResult> => {
      // Step 1: lock the customer and read the facts from the database.
      // From here on, this customer's other order requests wait for us.
      const owner = await ordersRepository.lockOwner(client, userId);

      if (owner === null || !owner.isActive) {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Please log in to continue.",
        );
      }
      if (owner.role !== "customer") {
        throw new AppError(
          403,
          "FORBIDDEN",
          "Only customer accounts can place orders.",
        );
      }
      const phoneNumber = owner.phoneNumber;
      if (phoneNumber === null) {
        throw new AppError(
          400,
          "PHONE_NUMBER_REQUIRED",
          "Add a phone number to your profile before placing an order.",
        );
      }

      // Step 2: has THIS customer already saved this checkout attempt? Then return it, change nothing.
      const existing = await ordersRepository.findOrderByUserAndKey(
        client,
        userId,
        idempotencyKey,
      );
      if (existing !== null) {
        return { order: existing, replayed: true };
      }

      // Step 3: the pickup branch must exist and be active.
      const branch = await ordersRepository.lockActiveBranch(
        client,
        input.branchId,
      );
      if (branch === null) {
        throw new AppError(
          409,
          "BRANCH_UNAVAILABLE",
          "That pickup branch is not available. Please choose another branch.",
        );
      }

      // Step 4: one customer cannot hold the shelves with many unpaid orders.
      const openOrders = await ordersRepository.countOpenUnpaidOrders(
        client,
        userId,
      );
      if (openOrders >= env.MAX_OPEN_UNPAID_ORDERS) {
        throw new AppError(
          409,
          "TOO_MANY_OPEN_ORDERS",
          `You already have ${openOrders} unpaid ${openOrders === 1 ? "order" : "orders"}. Pay for one of them, or wait until it expires, before placing a new order.`,
        );
      }

      // Step 5: lock the books. input.items is already merged and sorted by id.
      const products = await ordersRepository.lockProducts(
        client,
        input.items.map((item) => item.productId),
      );
      const productById = new Map(
        products.map((product) => [product.id, product]),
      );

      // Step 6: price every line from the CURRENT database price and check the stock.
      const lines: OrderLine[] = [];
      const problems: StockProblem[] = [];

      for (const item of input.items) {
        const product = productById.get(item.productId);

        if (product === undefined) {
          throw new AppError(
            404,
            "NOT_FOUND",
            "One of the books in your order is no longer available. Please refresh your cart.",
          );
        }

        if (product.stock < item.quantity) {
          problems.push({
            path: `items.${product.id}`,
            message: stockMessage(product.name, product.stock),
          });
          continue;
        }

        lines.push({
          productId: product.id,
          name: product.name,
          unitPrice: product.price,
          quantity: item.quantity,
          lineTotal: product.price * item.quantity,
        });
      }

      const [firstProblem] = problems;
      if (firstProblem !== undefined) {
        throw new AppError(
          409,
          "INSUFFICIENT_STOCK",
          firstProblem.message,
          problems,
        );
      }

      const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
      if (total > MAX_TOTAL) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "This order is too large. Please split it into smaller orders.",
        );
      }

      // Step 7: take the stock. If a later step fails, the ROLLBACK gives it back.
      await ordersRepository.decrementStock(client, lines);

      // Step 8: save the order. A reference collision is rare, so we just ask again.
      let created: InsertedOrder | null = null;
      for (
        let attempt = 0;
        attempt < MAX_REFERENCE_ATTEMPTS && created === null;
        attempt += 1
      ) {
        created = await ordersRepository.insertOrder(client, {
          reference: generateOrderReference(todayInLagos()),
          idempotencyKey,
          userId,
          branchId: branch.id,
          fulfillmentMethod: input.fulfillmentMethod,
          customerName: owner.fullName,
          whatsappNumber: phoneNumber,
          email: owner.email,
          notes: input.notes,
          total,
          expiryHours: env.ORDER_EXPIRY_HOURS,
        });
      }
      if (created === null) {
        throw new Error("Could not create a unique order reference.");
      }

      // Step 9: the lines and the first history row. changed_by is the customer.
      const status: OrderStatus = "pending_payment";
      await ordersRepository.insertOrderItems(client, created.id, lines);
      await ordersRepository.insertStatusHistory(
        client,
        created.id,
        status,
        userId,
      );

      return {
        order: {
          id: created.id,
          reference: created.reference,
          status,
          fulfillmentMethod: input.fulfillmentMethod,
          paymentState: getPaymentState(status),
          total,
          customer: {
            fullName: owner.fullName,
            whatsappNumber: phoneNumber,
            email: owner.email,
            notes: input.notes,
          },
          branch,
          items: lines,
          createdAt: created.createdAt,
          expiresAt: created.expiresAt,
        },
        replayed: false,
      };
    });
  } catch (error) {
    // Safety net. The customer lock already makes two identical requests run one after the other,
    // so the second one normally finds the first one's order in Step 2. If the unique index
    // still fires, our transaction was rolled back (the stock is back), so we return the winner's order.
    if (isUniqueViolation(error, IDEMPOTENCY_CONSTRAINT)) {
      return withTransaction(async (client): Promise<CreateOrderResult> => {
        const existing = await ordersRepository.findOrderByUserAndKey(
          client,
          userId,
          idempotencyKey,
        );
        if (existing === null) {
          throw error;
        }
        return { order: existing, replayed: true };
      });
    }
    throw error;
  }
}
