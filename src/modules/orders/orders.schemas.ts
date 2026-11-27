import { z } from "zod";
import { mergeOrderItems } from "../../lib/orderItems.js";

const MAX_QUANTITY = 20;
const MAX_ID = 2_147_483_647;

const BRANCH_MESSAGE = "Choose a pickup branch.";
const NOTES_MESSAGE = "Notes can be up to 300 characters.";
const QUANTITY_MESSAGE = `Choose between 1 and ${MAX_QUANTITY} copies of each book.`;

// No customer, no address, no price, no total and no user id here, on purpose.
// The customer is the logged-in account, and the prices come from the database.
// strictObject refuses any of them if someone sends them.
const orderItemSchema = z.strictObject({
  productId: z.number().int().positive().max(MAX_ID),
  quantity: z
    .number()
    .int()
    .min(1, QUANTITY_MESSAGE)
    .max(MAX_QUANTITY, QUANTITY_MESSAGE),
});

export const createOrderSchema = z.strictObject({
  fulfillmentMethod: z.enum(["branch_pickup", "waybill"]).default("branch_pickup"),
  branchId: z
    .number(BRANCH_MESSAGE)
    .int(BRANCH_MESSAGE)
    .positive(BRANCH_MESSAGE)
    .max(MAX_ID, BRANCH_MESSAGE),
  // For example the name of the person who will collect the books.
  notes: z.string().trim().max(300, NOTES_MESSAGE).default(""),
  items: z
    .array(orderItemSchema)
    .min(1, "Your cart is empty.")
    .max(30, "An order can have at most 30 different books.")
    // Merge repeated books, sorted by id (this is also our lock order).
    .transform(mergeOrderItems)
    // After merging, one book may still not go above the limit.
    .refine(
      (items) => items.every((item) => item.quantity <= MAX_QUANTITY),
      `You can order at most ${MAX_QUANTITY} copies of one book.`,
    ),
});

// The cleaned data: repeated books are merged and sorted, notes is always a string.
export type CreateOrderInput = z.output<typeof createOrderSchema>;

// The header is REQUIRED now. The browser makes one UUID per checkout attempt.
// It is lower-cased, so "ABC..." and "abc..." are the same key.
export const idempotencyKeySchema = z
  .string("The Idempotency-Key header is required.")
  .trim()
  .uuid("The Idempotency-Key header must be a UUID.")
  .toLowerCase();
