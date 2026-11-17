import { AppError } from "../../lib/errors.js";
import { todayInLagos } from "../../lib/dates.js";
import type { MindShelfEvent } from "../../types/event.js";
import type { ListEventsQuery } from "./events.schemas.js";
import * as eventsRepository from "./events.repository.js";

export async function listEvents(
  query: ListEventsQuery,
): Promise<MindShelfEvent[]> {
  // "Upcoming" means today (in Lagos) or later.
  const upcomingFrom = query.upcoming === "true" ? todayInLagos() : null;
  return eventsRepository.findAllPublished(upcomingFrom);
}

export async function getEvent(id: number): Promise<MindShelfEvent> {
  const event = await eventsRepository.findPublishedById(id);

  if (event === null) {
    throw new AppError(404, "NOT_FOUND", "We could not find that event.");
  }

  return event;
}
