import { withTransaction } from "../../db/transaction.js";
import { todayInLagos } from "../../lib/dates.js";
import { isForeignKeyViolation } from "../../lib/dbErrors.js";
import { AppError } from "../../lib/errors.js";
import type { AdminEvent } from "../../types/event.js";
import type {
  CreateEventBody,
  UpdateEventBody,
} from "./adminEvents.schemas.js";
import * as adminEventsRepository from "./adminEvents.repository.js";

function eventNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "We could not find that event.");
}

// An event date in the past is almost always a typo. "Past" means before today in Lagos.
function assertNotPast(date: string): void {
  if (date < todayInLagos()) {
    const message = "The event date cannot be in the past.";
    throw new AppError(400, "VALIDATION_ERROR", message, [
      { path: "date", message },
    ]);
  }
}

export function listAdminEvents(): Promise<AdminEvent[]> {
  return adminEventsRepository.findAll();
}

export function createEvent(input: CreateEventBody): Promise<AdminEvent> {
  assertNotPast(input.date);
  return adminEventsRepository.insert(input, input.isPublished ?? true);
}

export async function updateEvent(
  id: number,
  changes: UpdateEventBody,
): Promise<AdminEvent> {
  if (changes.date !== undefined) {
    assertNotPast(changes.date);
  }

  // The lock and the update happen in ONE transaction, so a visitor cannot take a spot
  // between our check and our change.
  return withTransaction(async (client) => {
    const current = await adminEventsRepository.lockEvent(client, id);
    if (current === null) {
      throw eventNotFound();
    }

    let spotsLeft: number | null = null;

    if (changes.capacity !== undefined) {
      // Spots already taken = capacity - spots left. The new capacity must still hold them all.
      const taken = current.capacity - current.spotsLeft;

      if (changes.capacity < taken) {
        throw new AppError(
          409,
          "CAPACITY_TOO_LOW",
          `${taken} spot${taken === 1 ? " is" : "s are"} already taken, so the capacity cannot be lower than ${taken}.`,
        );
      }

      spotsLeft = changes.capacity - taken;
    }

    return adminEventsRepository.update(client, id, changes, spotsLeft);
  });
}

// An event with registrations (even cancelled ones) cannot be deleted. Unpublish it instead.
export async function deleteEvent(id: number): Promise<void> {
  try {
    const found = await adminEventsRepository.remove(id);
    if (!found) {
      throw eventNotFound();
    }
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new AppError(
        409,
        "EVENT_HAS_REGISTRATIONS",
        "This event already has registrations, so it cannot be deleted. Unpublish it instead.",
      );
    }
    throw error;
  }
}
