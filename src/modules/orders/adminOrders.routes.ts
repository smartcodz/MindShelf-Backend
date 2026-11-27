import { Router } from "express";
import { adminLimiter } from "../../middleware/rateLimiters.js";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import {
  getAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
  verifyAdminOrderPayment,
} from "./adminOrders.controller.js";

// Mounted at /api/v1/admin/orders. Every route here is admin only.
export const adminOrdersRouter = Router();

// requireAdmin first, so the limiter can count per admin account.
adminOrdersRouter.use(...requireAdmin, adminLimiter);

adminOrdersRouter.get("/", listAdminOrders);
adminOrdersRouter.get("/:id", getAdminOrder);
adminOrdersRouter.post("/:id/payments", verifyAdminOrderPayment);
adminOrdersRouter.patch("/:id/status", updateAdminOrderStatus);
