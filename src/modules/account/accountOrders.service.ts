import { AppError } from "../../lib/errors.js";
import type { AccountOrder, OrderSummary } from "../../types/order.js";
import * as accountOrdersRepository from "./accountOrders.repository.js";
import type { ListOrdersQuery } from "./accountOrders.schemas.js";

// ONE message for every kind of miss. It never says whether the order exists but belongs to someone else.
const ORDER_NOT_FOUND_MESSAGE = "We could not find that order.";

export interface OrdersPage {
  items: OrderSummary[];
  total: number;
}

// `userId` comes from the verified token. The page numbers come from the query.
export async function listMyOrders(
  userId: number,
  query: ListOrdersQuery,
): Promise<OrdersPage> {
  const [total, items] = await Promise.all([
    accountOrdersRepository.countByUser(userId),
    accountOrdersRepository.findPageByUser(
      userId,
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ),
  ]);

  return { items, total };
}

// The service decides the rule ("a miss is always the same 404").
// The repository only finds the row, and it only ever looks at THIS user's orders.
export async function getMyOrder(
  userId: number,
  reference: string,
): Promise<AccountOrder> {
  const order = await accountOrdersRepository.findOneByUserAndReference(
    userId,
    reference,
  );

  if (order === null) {
    throw new AppError(404, "ORDER_NOT_FOUND", ORDER_NOT_FOUND_MESSAGE);
  }

  return order;
}
