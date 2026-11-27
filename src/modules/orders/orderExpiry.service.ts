import { withTransaction } from "../../db/transaction.js";
import { logger } from "../../lib/logger.js";
import * as expiryRepository from "./orderExpiry.repository.js";

const BATCH_SIZE = 50; // orders cancelled in one transaction
const MAX_BATCHES = 20; // a safety limit for one run

// Cancels ONE batch of expired unpaid orders, all or nothing.
// The order of the steps matters: orders (already locked by the first query), then the book rows in id order.
async function expireOneBatch(): Promise<number> {
  return withTransaction(async (client): Promise<number> => {
    const orderIds = await expiryRepository.lockExpiredOrderIds(
      client,
      BATCH_SIZE,
    );
    if (orderIds.length === 0) {
      return 0;
    }

    const lines = await expiryRepository.sumItemsByProduct(client, orderIds);
    await expiryRepository.lockProductRows(
      client,
      lines.map((line) => line.productId),
    );
    await expiryRepository.restoreStock(client, lines);
    await expiryRepository.cancelOrders(client, orderIds);
    await expiryRepository.insertCancelledHistory(client, orderIds);

    return orderIds.length;
  });
}

// Cancels every expired unpaid order (in batches) and returns how many it cancelled.
// Running it twice cannot restore the stock twice: a cancelled order is no longer pending.
export async function expireStaleOrders(): Promise<number> {
  let total = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const cancelled = await expireOneBatch();
    total += cancelled;
    if (cancelled < BATCH_SIZE) {
      break;
    }
  }

  return total;
}

// The version that the timer and POST /orders call.
// - It never throws: a failed sweep must not break a customer's order or crash the server.
// - It never overlaps itself inside one server process.
// - It logs only a number, never personal data.
// (Several servers at once are also safe: SKIP LOCKED keeps them away from each other.)
let isSweeping = false;

export async function runExpirySweep(): Promise<number> {
  if (isSweeping) {
    return 0;
  }

  isSweeping = true;
  try {
    const cancelled = await expireStaleOrders();
    if (cancelled > 0) {
      logger.info(
        { expiredOrders: cancelled },
        "Cancelled unpaid orders that expired",
      );
    }
    return cancelled;
  } catch (err) {
    logger.error({ err }, "Could not cancel expired orders");
    return 0;
  } finally {
    isSweeping = false;
  }
}
