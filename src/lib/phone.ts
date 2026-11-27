// Accepts the ways Nigerians write a mobile number and returns ONE standard form.
//   0803 123 4567      -> +2348031234567
//   +234 803 123 4567  -> +2348031234567
//   2348031234567      -> +2348031234567
// Anything else (too short, wrong network prefix, letters) returns null.
const PHONE_PATTERN = /^(?:\+?234|0)([789][01]\d{8})$/;

export function normalizeNigerianPhone(input: string): string | null {
  // Remove the spaces and punctuation people like to type.
  const cleaned = input.replace(/[\s\-().]/g, "");
  const match = PHONE_PATTERN.exec(cleaned);

  if (match === null) {
    return null;
  }

  // match[1] is the 10 digits after the 0 or the 234.
  return `+234${match[1]}`;
}
