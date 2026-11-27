import { withTransaction } from "../../db/transaction.js";
import { isUniqueViolation } from "../../lib/dbErrors.js";
import { toCsv } from "../../lib/csv.js";
import { AppError } from "../../lib/errors.js";
import type { AdminRegistration } from "../../types/registration.js";
import type {
  AdminListRegistrationsQuery,
  UpdateRegistrationBody,
} from "./adminRegistrations.schemas.js";
import * as adminRegistrationsRepository from "./adminRegistrations.repository.js";

// The same unique index that registrations.service.ts watches.
const DUPLICATE_CONSTRAINT = "registrations_event_email_uniq";

function registrationNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "We could not find that registration.");
}

export function listRegistrations(
  query: AdminListRegistrationsQuery,
): Promise<AdminRegistration[]> {
  return adminRegistrationsRepository.findAll({
    eventId: query.eventId ?? null,
    status: query.status ?? null,
    paymentStatus: query.paymentStatus ?? null,
  });
}

export function registrationsToCsv(rows: AdminRegistration[]): string {
  return toCsv(
    [
      "ID",
      "Event ID",
      "Event",
      "Full name",
      "Email",
      "WhatsApp",
      "Registered at",
      "Status",
      "Payment status",
    ],
    rows.map((row) => [
      String(row.id),
      String(row.eventId),
      row.eventTitle,
      row.fullName,
      row.email,
      row.whatsappNumber,
      row.registeredAt,
      row.status,
      row.paymentStatus,
    ]),
  );
}

export async function updateRegistration(
  id: number,
  changes: UpdateRegistrationBody,
): Promise<AdminRegistration> {
  try {
    return await withTransaction(async (client) => {
      // Lock the event, then the registration (same order as the public registration code).
      const event = await adminRegistrationsRepository.lockEventOfRegistration(
        client,
        id,
      );
      const currentStatus =
        await adminRegistrationsRepository.lockRegistrationStatus(client, id);

      if (event === null || currentStatus === null) {
        throw registrationNotFound();
      }

      // Free events have no payment to record.
      if (changes.paymentStatus !== undefined && event.price === 0) {
        throw new AppError(
          409,
          "PAYMENT_NOT_REQUIRED",
          "This event is free, so there is no payment to record.",
        );
      }

      const newStatus = changes.status ?? currentStatus;

      if (currentStatus === "confirmed" && newStatus === "cancelled") {
        await adminRegistrationsRepository.releaseSpot(client, event.eventId);
      }

      if (currentStatus === "cancelled" && newStatus === "confirmed") {
        const tookSpot = await adminRegistrationsRepository.takeSpot(
          client,
          event.eventId,
        );
        if (!tookSpot) {
          throw new AppError(
            409,
            "EVENT_SOLD_OUT",
            "This event is full, so this registration cannot be confirmed again.",
          );
        }
      }

      return await adminRegistrationsRepository.update(client, id, changes);
    });
  } catch (error) {
    // The same email already has a confirmed registration for this event.
    // The transaction was rolled back, so the spot we took is given back automatically.
    if (isUniqueViolation(error, DUPLICATE_CONSTRAINT)) {
      throw new AppError(
        409,
        "ALREADY_REGISTERED",
        "This email already has a confirmed registration for this event.",
      );
    }
    throw error;
  }
}
