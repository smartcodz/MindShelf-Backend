// Lagos is UTC+1 all year. Between 00:00 and 01:00 in Lagos, the UTC date is still "yesterday",
// so we never use the server's own date for business rules. We always ask for the Lagos date.
const lagosFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function readPart(
  parts: Intl.DateTimeFormatPart[],
  type: "year" | "month" | "day",
): string {
  const value = parts.find((part) => part.type === type)?.value;
  if (value === undefined) {
    throw new Error(`Could not read the ${type} of the Lagos date.`);
  }
  return value;
}

// Returns today's date in Lagos as "YYYY-MM-DD", for example "2026-11-17".
// `now` is a parameter so tests can pass a fixed moment.
export function todayInLagos(now: Date = new Date()): string {
  const parts = lagosFormatter.formatToParts(now);
  return `${readPart(parts, "year")}-${readPart(parts, "month")}-${readPart(parts, "day")}`;
}
