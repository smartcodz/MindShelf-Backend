// Postgres reports a broken database rule with an error code.
// Passing the constraint name makes sure we only react to the rule we expect.
function isPostgresError(
  error: unknown,
  code: string,
  constraint?: string,
): boolean {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== code
  ) {
    return false;
  }

  if (constraint === undefined) {
    return true;
  }

  return "constraint" in error && error.constraint === constraint;
}

// 23505: "this value already exists".
export function isUniqueViolation(
  error: unknown,
  constraint?: string,
): boolean {
  return isPostgresError(error, "23505", constraint);
}

// 23503: "another table still points to this row" (for example, an event with registrations).
export function isForeignKeyViolation(
  error: unknown,
  constraint?: string,
): boolean {
  return isPostgresError(error, "23503", constraint);
}
