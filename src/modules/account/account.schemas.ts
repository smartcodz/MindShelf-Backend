import { z } from "zod";
import { whatsappNumberSchema } from "../../lib/schemas.js";
import { customerNameSchema, newPasswordSchema } from "../auth/auth.schemas.js";

// strictObject: "email", "role", "id" and any other field are rejected.
// A customer cannot change their email here (that needs its own verification flow),
// and can never change their role.
export const updateProfileBodySchema = z
  .strictObject({
    fullName: customerNameSchema.optional(),
    phoneNumber: whatsappNumberSchema.optional(),
  })
  .refine(
    (body) => body.fullName !== undefined || body.phoneNumber !== undefined,
    { error: "Send at least one thing to change." },
  );

export type UpdateProfileBody = z.output<typeof updateProfileBodySchema>;

export const changePasswordBodySchema = z
  .strictObject({
    currentPassword: z
      .string({ error: "Enter your current password." })
      .min(1, "Enter your current password.")
      .max(200, "Enter your current password."),
    password: newPasswordSchema,
    confirmPassword: z
      .string({ error: "Type your new password again to confirm it." })
      .max(200, "Type your new password again to confirm it."),
  })
  .refine((body) => body.password === body.confirmPassword, {
    path: ["confirmPassword"],
    error: "The passwords do not match. Type the same password again.",
  })
  .refine((body) => body.password !== body.currentPassword, {
    path: ["password"],
    error: "Choose a password that is different from your current one.",
  });

export type ChangePasswordBody = z.output<typeof changePasswordBodySchema>;
