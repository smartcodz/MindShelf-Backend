import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";

export const registrationIdParamsSchema = z.strictObject({
  id: idParamSchema("registration"),
});

// GET /admin/registrations?eventId=&status=&paymentStatus=&format=
// strictObject: any other query parameter is rejected with a 400.
export const adminListRegistrationsQuerySchema = z.strictObject({
  eventId: idParamSchema("event").optional(),
  status: z
    .enum(["confirmed", "cancelled"], {
      error: "The status must be confirmed or cancelled.",
    })
    .optional(),
  paymentStatus: z
    .enum(["not_required", "pending", "paid"], {
      error: "The payment status must be not_required, pending or paid.",
    })
    .optional(),
  format: z
    .enum(["json", "csv"], { error: "The format must be json or csv." })
    .optional(),
});

// PATCH body. An admin can set pending or paid. "not_required" is decided by the event price, never by hand.
export const updateRegistrationBodySchema = z
  .strictObject({
    status: z.enum(["confirmed", "cancelled"], {
      error: "The status must be confirmed or cancelled.",
    }),
    paymentStatus: z.enum(["pending", "paid"], {
      error: "The payment status must be pending or paid.",
    }),
  })
  .partial()
  .refine(
    (changes) => Object.keys(changes).length > 0,
    "Send at least one field to change.",
  );

export type AdminListRegistrationsQuery = z.output<
  typeof adminListRegistrationsQuerySchema
>;
export type UpdateRegistrationBody = z.output<
  typeof updateRegistrationBodySchema
>;
