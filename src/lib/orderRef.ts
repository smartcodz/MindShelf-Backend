import { randomInt } from "node:crypto";

// "2026-11-20" -> captures 26, 11 and 20.
const LAGOS_DATE_PATTERN = /^\d{2}(\d{2})-(\d{2})-(\d{2})$/;

// Four random digits from the operating system's secure random source.
function defaultRandomFourDigits(): number {
  return randomInt(0, 10_000);
}

// Builds a reference like MS-261120-4821.
//   lagosDate         today's date in Lagos, as "YYYY-MM-DD" (the caller passes todayInLagos())
//   randomFourDigits  a number from 0 to 9999. Tests pass a fixed one so the result is predictable.
// This function only BUILDS the text. The orders service handles the rare case where
// the same reference already exists, by asking for another one.
export function generateOrderReference(
  lagosDate: string,
  randomFourDigits: () => number = defaultRandomFourDigits,
): string {
  const match = LAGOS_DATE_PATTERN.exec(lagosDate);
  if (match === null) {
    throw new Error(`Expected a date like 2026-11-20, but got "${lagosDate}".`);
  }

  const [, year, month, day] = match;
  const digits = String(randomFourDigits()).padStart(4, "0");

  return `MS-${year}${month}${day}-${digits}`;
}
