import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";
import { CATEGORIES } from "../../types/product.js";

export const productIdParamsSchema = z.strictObject({
  id: idParamSchema("book"),
});

// ---------- GET /products?search=&category=&page=&limit= ----------
// Query values always arrive as text, so numbers are checked as text first and then converted.

// An empty search box (?search=) simply means "no search".
const searchSchema = z
  .string()
  .trim()
  .max(100, "The search text can be at most 100 characters.")
  .transform((value) => (value === "" ? undefined : value));

const categorySchema = z.enum(CATEGORIES);

const pageSchema = z
  .string()
  .regex(/^[1-9]\d{0,5}$/, "The page must be a whole number like 1.")
  .transform(Number);

const limitSchema = z
  .string()
  .regex(/^[1-9]\d{0,2}$/, "The limit must be a whole number from 1 to 100.")
  .transform(Number)
  .pipe(z.number().max(100, "The limit must be a whole number from 1 to 100."));

// strictObject: any other query parameter is rejected with a 400.
export const listProductsQuerySchema = z.strictObject({
  search: searchSchema.optional(),
  category: categorySchema.optional(),
  page: pageSchema.optional(),
  limit: limitSchema.optional(),
});

export type ListProductsQuery = z.output<typeof listProductsQuerySchema>;

// ---------- POST /products and PATCH /products/:id (admin) ----------
// These rules are copied from the React form (src/lib/productValidation.ts).
// The browser can be bypassed, so the server checks everything again.

const PRICE_MESSAGE = "Use a whole number above 0, for example 7500.";
const STOCK_MESSAGE = "Use a whole number, 0 or more.";
const RATING_MESSAGE = "Use a number from 0 to 5, for example 4.5.";
const IMAGE_MESSAGE = "Enter a full web address starting with https://.";

function isWebAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// The database keeps one decimal (numeric(2,1)). Instead of silently rounding 4.55,
// we refuse it. The small tolerance avoids floating-point noise (4.7 * 10 is 47.00000000000001).
function hasAtMostOneDecimal(value: number): boolean {
  return Math.abs(value * 10 - Math.round(value * 10)) < 1e-9;
}

const nameSchema = z
  .string({ error: "Enter the book title." })
  .trim()
  .min(2, "The title needs at least 2 characters.")
  .max(100, "Shorten the title to 100 characters or fewer.");

const productCategorySchema = z.enum(CATEGORIES, {
  error: "Choose a category from the list.",
});

const priceSchema = z
  .number({ error: "Enter the price in naira." })
  .int(PRICE_MESSAGE)
  .min(1, PRICE_MESSAGE)
  .max(10_000_000, "The price cannot be more than 10,000,000 naira.");

const stockSchema = z
  .number({ error: "Enter how many copies you have. Use 0 if none." })
  .int(STOCK_MESSAGE)
  .min(0, STOCK_MESSAGE)
  .max(100_000, "The stock cannot be more than 100,000 copies.");

const ratingSchema = z
  .number({ error: "Enter a rating from 0 to 5." })
  .min(0, RATING_MESSAGE)
  .max(5, RATING_MESSAGE)
  .refine(hasAtMostOneDecimal, "Use at most one decimal, for example 4.5.")
  .default(0);

// An empty string is allowed: the site draws a cover for the book.
const imageSchema = z
  .string({ error: IMAGE_MESSAGE })
  .trim()
  .max(500, "The image link can be at most 500 characters.")
  .refine((value) => value === "" || isWebAddress(value), IMAGE_MESSAGE);

const descriptionSchema = z
  .string()
  .trim()
  .max(500, "Shorten the description to 500 characters or fewer.")
  .default("");

// The fields of a book that an admin may set. No id, no createdAt.
const productFields = {
  name: nameSchema,
  category: productCategorySchema,
  price: priceSchema,
  stock: stockSchema,
  rating: ratingSchema,
  image: imageSchema,
  description: descriptionSchema,
};

// strictObject: an unknown field such as "id" or "isActive" is rejected with a 400.
export const createProductBodySchema = z.strictObject(productFields);

// PATCH: every field is optional, plus isActive (hide or show again).
// But an empty body would change nothing, so at least one field is required.
export const updateProductBodySchema = z
  .strictObject({
    ...productFields,
    isActive: z.boolean({ error: "isActive must be true or false." }),
  })
  .partial()
  .refine(
    (changes) => Object.keys(changes).length > 0,
    "Send at least one field to change.",
  );

export type CreateProductBody = z.output<typeof createProductBodySchema>;
export type UpdateProductBody = z.output<typeof updateProductBodySchema>;
