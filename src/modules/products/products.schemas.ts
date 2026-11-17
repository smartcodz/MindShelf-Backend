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
