import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";
import { EVENT_MODES, EVENT_TOPICS, EVENT_TYPES } from "../../types/event.js";

export const adminEventIdParamsSchema = z.strictObject({
  id: idParamSchema("event"),
});

// GET /admin/events takes no query parameters. strictObject rejects any that are sent.
export const listAdminEventsQuerySchema = z.strictObject({});

// ---------- POST /admin/events and PATCH /admin/events/:id ----------

const DATE_MESSAGE = "Enter a real date like 2027-03-20.";
const IMAGE_MESSAGE = "Enter a full web address starting with https://.";
const PRICE_MESSAGE = "Use a whole number, 0 or more. Use 0 for a free event.";
const CAPACITY_MESSAGE = "Use a whole number from 1 to 100,000.";

function isWebAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// "2027-02-30" has the right shape but is not a real day. We build the date and check it survived.
function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const eventFields = {
  title: z
    .string({ error: "Enter the event title." })
    .trim()
    .min(3, "The title needs at least 3 characters.")
    .max(120, "Shorten the title to 120 characters or fewer."),
  type: z.enum(EVENT_TYPES, { error: "Choose an event type from the list." }),
  topic: z.enum(EVENT_TOPICS, { error: "Choose a topic from the list." }),
  date: z
    .string({ error: DATE_MESSAGE })
    .regex(/^\d{4}-\d{2}-\d{2}$/, DATE_MESSAGE)
    .refine(isRealDate, DATE_MESSAGE),
  time: z
    .string({ error: "Enter the start time, for example 10:00 AM." })
    .trim()
    .min(1, "Enter the start time, for example 10:00 AM.")
    .max(30, "The time can be at most 30 characters."),
  venue: z
    .string({ error: "Enter the venue, or Zoom for an online event." })
    .trim()
    .min(2, "Enter the venue, or Zoom for an online event.")
    .max(200, "The venue can be at most 200 characters."),
  mode: z.enum(EVENT_MODES, { error: "Choose In person or Online." }),
  price: z
    .number({ error: "Enter the price in naira. Use 0 for a free event." })
    .int(PRICE_MESSAGE)
    .min(0, PRICE_MESSAGE)
    .max(10_000_000, "The price cannot be more than 10,000,000 naira."),
  description: z
    .string({ error: "Write a short description of the event." })
    .trim()
    .min(20, "Write at least 20 characters so people know what to expect.")
    .max(1000, "Shorten the description to 1000 characters or fewer."),
  // An empty string is allowed: the site shows a fallback picture.
  image: z
    .string({ error: IMAGE_MESSAGE })
    .trim()
    .max(500, "The image link can be at most 500 characters.")
    .refine((value) => value === "" || isWebAddress(value), IMAGE_MESSAGE),
  capacity: z
    .number({ error: "Enter how many people can attend." })
    .int(CAPACITY_MESSAGE)
    .min(1, CAPACITY_MESSAGE)
    .max(100_000, CAPACITY_MESSAGE),
};

const isPublishedSchema = z.boolean({
  error: "isPublished must be true or false.",
});

// strictObject: nobody can send spotsLeft, id or createdAt.
// isPublished is optional when creating (the service uses true).
export const createEventBodySchema = z.strictObject({
  ...eventFields,
  isPublished: isPublishedSchema.optional(),
});

// PATCH: every field is optional, but an empty body would change nothing.
export const updateEventBodySchema = z
  .strictObject({
    ...eventFields,
    isPublished: isPublishedSchema,
  })
  .partial()
  .refine(
    (changes) => Object.keys(changes).length > 0,
    "Send at least one field to change.",
  );

export type CreateEventBody = z.output<typeof createEventBodySchema>;
export type UpdateEventBody = z.output<typeof updateEventBodySchema>;
