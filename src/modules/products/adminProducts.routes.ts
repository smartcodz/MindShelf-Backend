import { Router } from "express";
import { adminLimiter } from "../../middleware/rateLimiters.js";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import { listAdminProducts } from "./products.controller.js";

// Mounted at /api/v1/admin/products. Every route here is admin only.
export const adminProductsRouter = Router();

// requireAdmin first, so the limiter can count per admin account.
adminProductsRouter.use(...requireAdmin, adminLimiter);

adminProductsRouter.get("/", listAdminProducts);
