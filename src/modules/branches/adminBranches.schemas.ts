import { z } from "zod";
import { emailSchema } from "../../lib/schemas.js";
import { normalizeNigerianPhone } from "../../lib/phone.js";

// ---------- POST /admin/branches and PATCH /admin/branches/:id ----------

const PHONE_MESSAGE =
  "Enter a valid Nigerian phone number, like 0803 123 4567.";

const branchFields = {
  name: z
    .string({ error: "Enter the branch name." })
    .trim()
    .min(2, "The branch name needs at least 2 characters.")
    .max(80, "Shorten the branch name to 80 characters or fewer."),
  addressLine: z
    .string({ error: "Enter the street address." })
    .trim()
    .min(5, "The address needs at least 5 characters.")
    .max(200, "Shorten the address to 200 characters or fewer."),
  city: z
    .string({ error: "Enter the city." })
    .trim()
    .min(2, "Enter the city.")
    .max(80, "The city can be at most 80 characters."),
  state: z
    .string({ error: "Enter the state." })
    .trim()
    .min(2, "Enter the state.")
    .max(80, "The state can be at most 80 characters."),
  // Checks the number, then replaces it with the standard form +234XXXXXXXXXX.
  phone: z
    .string({ error: PHONE_MESSAGE })
    .refine((value) => normalizeNigerianPhone(value) !== null, PHONE_MESSAGE)
    .transform((value) => normalizeNigerianPhone(value) ?? value),
  // A real email, or null to have none. An empty string is refused on purpose.
  email: emailSchema.nullable(),
  openingHours: z
    .string({
      error: "Enter the opening hours, for example Mon to Sat, 8am to 7pm.",
    })
    .trim()
    .min(3, "Enter the opening hours, for example Mon to Sat, 8am to 7pm.")
    .max(200, "Shorten the opening hours to 200 characters or fewer."),
};

const isActiveSchema = z.boolean({ error: "isActive must be true or false." });

// strictObject: nobody can send id, createdAt or any other unknown field.
// email and isActive are optional when creating (no email, active).
export const createBranchBodySchema = z.strictObject({
  name: branchFields.name,
  addressLine: branchFields.addressLine,
  city: branchFields.city,
  state: branchFields.state,
  phone: branchFields.phone,
  email: branchFields.email.optional(),
  openingHours: branchFields.openingHours,
  isActive: isActiveSchema.optional(),
});

// PATCH: every field is optional, but an empty body would change nothing.
export const updateBranchBodySchema = z
  .strictObject({
    ...branchFields,
    isActive: isActiveSchema,
  })
  .partial()
  .refine(
    (changes) => Object.keys(changes).length > 0,
    "Send at least one field to change.",
  );

export type CreateBranchBody = z.output<typeof createBranchBodySchema>;
export type UpdateBranchBody = z.output<typeof updateBranchBodySchema>;
