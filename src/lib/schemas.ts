import { z } from "zod";
import { normalizeNigerianPhone } from "./phone.js";

// Builds the rule for an id in a URL such as /products/5 or /events/2.
// `label` only changes the wording of the messages ("book", "event").
// URL parameters arrive as text, so we check the text, turn it into a number,
// then make sure it fits in a Postgres integer (otherwise the query would crash with a 500).
// We let TypeScript work out the return type here, because Zod's own type name is very long.
export function idParamSchema(label: string) {
  return z
    .string()
    .regex(/^[1-9]\d{0,9}$/, `The ${label} id must be a whole number like 5.`)
    .transform(Number)
    .pipe(z.number().max(2_147_483_647, `The ${label} id is too large.`));
}

// ---------- Pieces shared by registrations, orders and (later) other forms ----------
// The messages are written for a person, because the React site shows them as they are.

const FULL_NAME_MESSAGE = "Enter your full name (2 to 80 characters).";
const EMAIL_MESSAGE = "Enter a valid email address.";
const WHATSAPP_MESSAGE =
  "Enter a valid Nigerian WhatsApp number, like 0803 123 4567.";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, FULL_NAME_MESSAGE)
  .max(80, FULL_NAME_MESSAGE);

// We keep the email as typed (after trimming). The database compares it in lower case.
export const emailSchema = z
  .string()
  .trim()
  .refine(
    (value) => value.length <= 254 && EMAIL_PATTERN.test(value),
    EMAIL_MESSAGE,
  );

// Checks the number, then replaces it with the standard form +234XXXXXXXXXX.
export const whatsappNumberSchema = z
  .string()
  .refine((value) => normalizeNigerianPhone(value) !== null, WHATSAPP_MESSAGE)
  .transform((value) => normalizeNigerianPhone(value) ?? value);
