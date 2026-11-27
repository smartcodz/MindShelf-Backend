import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import { createRegistrationSchema } from "./registrations.schemas.js";
import * as registrationsService from "./registrations.service.js";

export const createRegistration: RequestHandler = async (req, res) => {
  const input = validateInput(createRegistrationSchema, req.body);
  const registration = await registrationsService.register(input);
  res.status(201).json(registration);
};
