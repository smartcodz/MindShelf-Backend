import type { PoolClient } from "pg";
import { withTransaction } from "../../db/transaction.js";
import { todayInLagos } from "../../lib/dates.js";
import { isUniqueViolation } from "../../lib/dbErrors.js";
import { AppError } from "../../lib/errors.js";
import type {
  EventRegistration,
  PaymentStatus,
} from "../../types/registration.js";
import type { CreateRegistrationInput } from "./registrations.schemas.js";
import * as registrationsRepository from "./registrations.repository.js";

const DUPLICATE_CONSTRAINT = "registrations_event_email_uniq";

// The spot could not be taken. Find out why, so the visitor gets the right message.
async function explainFailedClaim(
  client: PoolClient,
  eventId: number,
  today: string,
): Promise<AppError> {
  const event = await registrationsRepository.findEventAvailability(
    client,
    eventId,
    today,
  );

  if (event === null || !event.isPublished) {
    return new AppError(404, "NOT_FOUND", "We could not find that event.");
  }
  if (event.isPast) {
    return new AppError(
      409,
      "EVENT_CLOSED",
      "Registration for this event has closed.",
    );
  }
  return new AppError(409, "EVENT_SOLD_OUT", "This event is full.");
}

export async function register(
  input: CreateRegistrationInput,
): Promise<EventRegistration> {
  const today = todayInLagos();

  try {
    return await withTransaction(async (client) => {
      // Step 1: take a spot. Nothing is final until COMMIT.
      const event = await registrationsRepository.claimSpot(
        client,
        input.eventId,
        today,
      );
      if (event === null) {
        throw await explainFailedClaim(client, input.eventId, today);
      }

      // Step 2: free events need no payment. Paid events wait for a bank transfer.
      const paymentStatus: PaymentStatus =
        event.price === 0 ? "not_required" : "pending";

      // Step 3: save the registration. If this throws, Step 1 is rolled back too.
      return await registrationsRepository.insertRegistration(
        client,
        input,
        paymentStatus,
      );
    });
  } catch (error) {
    // The unique index caught a second registration with the same email for this event.
    if (isUniqueViolation(error, DUPLICATE_CONSTRAINT)) {
      throw new AppError(
        409,
        "ALREADY_REGISTERED",
        "This email is already registered for this event.",
      );
    }
    throw error;
  }
}
