export interface RequestedItem {
  productId: number;
  quantity: number;
}

// Adds up repeated books and sorts them by productId, smallest first.
//   [{9, 1}, {21, 1}, {9, 2}]  ->  [{9, 3}, {21, 1}]
// The ascending order matters: the service locks the book rows in this order,
// so two orders can never wait for each other (a deadlock).
export function mergeOrderItems(
  items: readonly RequestedItem[],
): RequestedItem[] {
  const quantities = new Map<number, number>();

  for (const item of items) {
    quantities.set(
      item.productId,
      (quantities.get(item.productId) ?? 0) + item.quantity,
    );
  }

  return [...quantities.entries()]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId - b.productId);
}
