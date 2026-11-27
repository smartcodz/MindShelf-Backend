import { Router } from "express";
import { changePasswordLimiter } from "../../middleware/rateLimiters.js";
import { requireAuth } from "../../middleware/requireAuth.js";
import {
  changePassword,
  getProfile,
  updateProfile,
} from "./account.controller.js";
import { getMyOrder, listMyOrders } from "./accountOrders.controller.js";

export const accountRouter = Router();

// Everything under /account needs a logged-in user. Customers AND admins may use it,
// but only ever for THEIR OWN account and THEIR OWN orders.
accountRouter.use(requireAuth);

accountRouter.get("/profile", getProfile);
accountRouter.patch("/profile", updateProfile);
// requireAuth runs first, so the limiter can count per account.
accountRouter.post("/change-password", changePasswordLimiter, changePassword);

// The URL carries only the order reference. Who the customer is comes from the token.
accountRouter.get("/orders", listMyOrders);
accountRouter.get("/orders/:reference", getMyOrder);
