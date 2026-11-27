import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export const orderIdParamsSchema = z.strictObject({
  id: idParamSchema("order"),
});

// GET /admin/orders?status=&branchId=&reference=&page=&pageSize=
// strictObject: any other query word is a 400.
export const adminListOrdersQuerySchema = z.strictObject({
  status: z
    .enum(
      ["pending_payment", "paid", "ready_for_pickup", "collected", "cancelled"],
      {
        error:
          "The status must be pending_payment, paid, ready_for_pickup, collected or cancelled.",
      },
    )
    .optional(),
  branchId: idParamSchema("branch").optional(),
  // Part of a reference is enough, for example "261121". Upper case, no wildcard characters.
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{1,20}$/, "Search with letters, numbers and dashes only.")
    .optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/, "The page must be a whole number like 1.")
    .default("1")
    .transform(Number),
  pageSize: z
    .string()
    .regex(/^[1-9]\d{0,2}$/, "The page size must be a whole number like 20.")
    .default(String(DEFAULT_PAGE_SIZE))
    .transform(Number)
    .pipe(
      z
        .number()
        .max(MAX_PAGE_SIZE, `The page size can be at most ${MAX_PAGE_SIZE}.`),
    ),
});

// "paid" is NOT allowed here on purpose: only a verified payment makes an order paid.
export const updateOrderStatusBodySchema = z.strictObject({
  status: z.enum(["ready_for_pickup", "collected", "cancelled"], {
    error:
      "The status must be ready_for_pickup, collected or cancelled. To mark an order paid, verify the payment.",
  }),
});

export const verifyPaymentBodySchema = z.strictObject({
  // The reference printed in the bank app. Stored in upper case so "abc123" and "ABC123"
  // can never be used as two different payments.
  bankReference: z
    .string({ error: "Enter the bank reference." })
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9._/-]{5,63}$/,
      "The bank reference must be 6 to 64 letters, numbers or . _ / - characters.",
    ),
  amount: z
    .number({ error: "The amount must be a number." })
    .int("The amount must be a whole number of naira.")
    .positive("The amount must be more than zero."),
  note: z
    .string()
    .trim()
    .max(300, "The note can be at most 300 characters.")
    .optional(),
});

export type AdminListOrdersQuery = z.output<typeof adminListOrdersQuerySchema>;
export type UpdateOrderStatusBody = z.output<
  typeof updateOrderStatusBodySchema
>;
export type VerifyPaymentBody = z.output<typeof verifyPaymentBodySchema>;
