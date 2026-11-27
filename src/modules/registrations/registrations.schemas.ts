import { z } from "zod";
import {
  emailSchema,
  fullNameSchema,
  whatsappNumberSchema,
} from "../../lib/schemas.js";

// strictObject: nobody can sneak in extra fields such as `status`, `paymentStatus` or `registeredAt`.
export const createRegistrationSchema = z.strictObject({
  eventId: z.number().int().positive().max(2_147_483_647),
  fullName: fullNameSchema,
  email: emailSchema,
  whatsappNumber: whatsappNumberSchema,
});

// The cleaned data: the phone is already +234XXXXXXXXXX here.
export type CreateRegistrationInput = z.output<typeof createRegistrationSchema>;
