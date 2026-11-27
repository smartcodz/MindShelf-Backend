import { Router } from "express";
import { createOrderLimiter } from "../../middleware/rateLimiters.js";
import { requireAuth } from "../../middleware/requireAuth.js";
import { createOrder } from "./orders.controller.js";

export const ordersRouter = Router();

// The order of the middleware matters:
// 1. requireAuth: no valid access token, no entry (401).
// 2. createOrderLimiter: counts attempts per ACCOUNT, so it must come after requireAuth.
// 3. createOrder: checks verified email, role, branch and limits inside the transaction.
// There is no public tracking route any more: customers read their own orders in Step 3.
ordersRouter.post("/", requireAuth, createOrderLimiter, createOrder);
