import { z } from "zod";

const REFERENCE_MESSAGE = "Enter an order reference like MS-261120-4821.";
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

// The reference in the URL is trimmed and made UPPER CASE, so "ms-261120-4821" works too.
// A wrong FORMAT is a 400. A right format that is not YOURS is the same 404 as a missing order.
export const orderReferenceParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^MS-\d{6}-\d{4}$/, REFERENCE_MESSAGE);

// Query values arrive as text. We check the text, turn it into a number, and give the
// missing ones a default. Unknown query words (like a cache-busting "?_=123") are ignored.
export const listOrdersQuerySchema = z.object({
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/, "The page must be a whole number like 1.")
    .default("1")
    .transform(Number),
  pageSize: z
    .string()
    .regex(/^[1-9]\d{0,2}$/, "The page size must be a whole number like 10.")
    .default(String(DEFAULT_PAGE_SIZE))
    .transform(Number)
    .pipe(
      z
        .number()
        .max(MAX_PAGE_SIZE, `The page size can be at most ${MAX_PAGE_SIZE}.`),
    ),
});

export type ListOrdersQuery = z.output<typeof listOrdersQuerySchema>;
