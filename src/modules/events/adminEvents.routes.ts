import { Router } from "express";
import { requireAdmin } from "../../middleware/requireAdmin.js";
import {
  createEvent,
  deleteEvent,
  listAdminEvents,
  updateEvent,
} from "./adminEvents.controller.js";

// Mounted at /api/v1/admin/events. Every route here is admin only.
export const adminEventsRouter = Router();

adminEventsRouter.use(...requireAdmin);

adminEventsRouter.get("/", listAdminEvents);
adminEventsRouter.post("/", createEvent);
adminEventsRouter.patch("/:id", updateEvent);
adminEventsRouter.delete("/:id", deleteEvent);
