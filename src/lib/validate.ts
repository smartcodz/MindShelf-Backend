import type { z } from "zod";
import { AppError } from "./errors.js";

// Checks data against a Zod schema.
// Success: returns the cleaned, correctly typed value.
// Failure: throws a 400 VALIDATION_ERROR that lists every problem field.
export function validateInput<S extends z.ZodType>(
  schema: S,
  data: unknown,
): z.output<S> {
  const result = schema.safeParse(data);

  if (result.success) {
    return result.data;
  }

  const details = result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));

  throw new AppError(
    400,
    "VALIDATION_ERROR",
    details[0]?.message ?? "Some of the information you sent is not valid.",
    details,
  );
}
