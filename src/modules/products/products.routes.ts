import { Router } from "express";
import { adminLimiter } from "../../middleware/rateLimiters.js";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import {
  createProduct,
  getProduct,
  hideProduct,
  listProducts,
  updateProduct,
} from "./products.controller.js";

export const productsRouter = Router();

// Paths here are relative to where the router is mounted (/api/v1/products).

// Public: anyone can read.
productsRouter.get("/", listProducts);
productsRouter.get("/:id", getProduct);

// Admin only: the guards run first, in order, then the per-admin limit, then the handler.
productsRouter.post("/", ...requireAdmin, adminLimiter, createProduct);
productsRouter.patch("/:id", ...requireAdmin, adminLimiter, updateProduct);
productsRouter.delete("/:id", ...requireAdmin, adminLimiter, hideProduct);
