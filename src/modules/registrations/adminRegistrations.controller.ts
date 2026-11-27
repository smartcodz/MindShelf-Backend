import type { RequestHandler } from "express";
import { todayInLagos } from "../../lib/dates.js";
import { validateInput } from "../../lib/validate.js";
import {
  adminListRegistrationsQuerySchema,
  registrationIdParamsSchema,
  updateRegistrationBodySchema,
} from "./adminRegistrations.schemas.js";
import * as adminRegistrationsService from "./adminRegistrations.service.js";

export const listAdminRegistrations: RequestHandler = async (req, res) => {
  const query = validateInput(adminListRegistrationsQuerySchema, req.query);
  const registrations =
    await adminRegistrationsService.listRegistrations(query);

  // This answer holds names, emails and phone numbers: nobody should cache it.
  res.set("Cache-Control", "no-store");

  if (query.format === "csv") {
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set(
      "Content-Disposition",
      `attachment; filename="registrations-${todayInLagos()}.csv"`,
    );
    res.send(adminRegistrationsService.registrationsToCsv(registrations));
    return;
  }

  // The body stays a plain array. The total travels in a header, like the products list.
  res.set("X-Total-Count", String(registrations.length));
  res.json(registrations);
};

export const updateAdminRegistration: RequestHandler = async (req, res) => {
  const { id } = validateInput(registrationIdParamsSchema, req.params);
  const changes = validateInput(updateRegistrationBodySchema, req.body);
  const registration = await adminRegistrationsService.updateRegistration(
    id,
    changes,
  );
  res.json(registration);
};
