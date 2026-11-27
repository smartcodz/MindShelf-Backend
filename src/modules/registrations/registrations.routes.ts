import { Router } from "express";
import {
  registrationEmailLimiter,
  registrationIpLimiter,
} from "../../middleware/rateLimiters.js";
import { createRegistration } from "./registrations.controller.js";

export const registrationsRouter = Router();

// Open to guests, protected by per-IP and per-email rate limits.
registrationsRouter.post(
  "/",
  registrationIpLimiter,
  registrationEmailLimiter,
  createRegistration,
);
