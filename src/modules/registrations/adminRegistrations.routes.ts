import { Router } from "express";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import {
  listAdminRegistrations,
  updateAdminRegistration,
} from "./adminRegistrations.controller.js";

// Mounted at /api/v1/admin/registrations. Every route here is admin only.
export const adminRegistrationsRouter = Router();

adminRegistrationsRouter.use(...requireAdmin);

adminRegistrationsRouter.get("/", listAdminRegistrations);
adminRegistrationsRouter.patch("/:id", updateAdminRegistration);
