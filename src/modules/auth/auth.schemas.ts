import { z } from "zod";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "../../lib/password.js";
import {
  emailSchema,
  fullNameSchema,
  whatsappNumberSchema,
} from "../../lib/schemas.js";

// ---------- Login ----------
// strictObject: any extra field (for example "role") is rejected.
// We do NOT trim the password: spaces may be part of it.
// The long maximum only stops someone sending a huge text to waste our time.
export const loginBodySchema = z.strictObject({
  email: emailSchema,
  password: z
    .string()
    .min(1, "Enter your password.")
    .max(200, "Enter your password."),
});

export type LoginBody = z.output<typeof loginBodySchema>;

// ---------- The password policy (one rule for the whole app) ----------
// 10 to 72 characters, at least one letter and one number.
// bcrypt silently ignores everything after 72 BYTES. Some characters use more than one byte,
// so we also check the bytes, otherwise a very long password could be cut without anyone knowing.
const PASSWORD_LENGTH_MESSAGE = `Use ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.`;

export const newPasswordSchema = z
  .string({ error: "Create a password." })
  .min(MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE)
  .max(MAX_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE)
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= MAX_PASSWORD_LENGTH,
    "That password is too long. Use a shorter one or fewer special characters.",
  )
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    "Include at least one letter and one number.",
  );

// ---------- Names ----------
// A name must not contain control characters (new lines and similar). We put the name in emails.
function hasNoControlCharacters(text: string): boolean {
  return Array.from(text).every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });
}

// Shared by register and the profile page, so both follow the same rule.
export const customerNameSchema = fullNameSchema.refine(
  hasNoControlCharacters,
  "Enter your full name (2 to 80 characters).",
);

// ---------- Register ----------
export const registerBodySchema = z
  .strictObject({
    fullName: customerNameSchema,
    email: emailSchema,
    // Same Nigerian mobile rule as events and orders. Stored as +234XXXXXXXXXX.
    phoneNumber: whatsappNumberSchema,
    password: newPasswordSchema,
    confirmPassword: z
      .string({ error: "Type your password again to confirm it." })
      .max(200, "Type your password again to confirm it."),
  })
  .refine((body) => body.password === body.confirmPassword, {
    path: ["confirmPassword"],
    error: "The passwords do not match. Type the same password again.",
  });

export type RegisterBody = z.output<typeof registerBodySchema>;

// ---------- Verify email and resend ----------
// A token we do not recognise is answered by the service with INVALID_TOKEN, so here we only
// make sure it is a reasonable piece of text.
export const verifyEmailBodySchema = z.strictObject({
  token: z.string({ error: "This link is not valid." }).min(1).max(200),
});

export const resendVerificationBodySchema = z.strictObject({
  email: emailSchema,
});

export type VerifyEmailBody = z.output<typeof verifyEmailBodySchema>;
export type ResendVerificationBody = z.output<
  typeof resendVerificationBodySchema
>;

// ---------- Forgot and reset password ----------
export const forgotPasswordBodySchema = z.strictObject({
  email: emailSchema,
});

export const resetPasswordBodySchema = z
  .strictObject({
    token: z.string({ error: "This link is not valid." }).min(1).max(200),
    password: newPasswordSchema,
    confirmPassword: z
      .string({ error: "Type your password again to confirm it." })
      .max(200, "Type your password again to confirm it."),
  })
  .refine((body) => body.password === body.confirmPassword, {
    path: ["confirmPassword"],
    error: "The passwords do not match. Type the same password again.",
  });

export type ForgotPasswordBody = z.output<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.output<typeof resetPasswordBodySchema>;
