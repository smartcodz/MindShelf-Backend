// Turns rows of text into a CSV file that is safe to open in Excel or Google Sheets.

// A cell that starts with = or @ (or a tab or line break) can run as a formula.
// A cell that starts with + or - is also dangerous, unless it is just a signed number
// such as our phone numbers (+2348031234567).
const FORMULA_START = /^[=@\t\r]/;
const SIGN_START = /^[+-]/;
const PLAIN_SIGNED_NUMBER = /^[+-]\d+$/;

// Puts ' in front of anything that could run as a formula, so the sheet shows it as plain text.
export function neutralizeFormula(text: string): string {
  const looksLikeFormula =
    FORMULA_START.test(text) ||
    (SIGN_START.test(text) && !PLAIN_SIGNED_NUMBER.test(text));
  return looksLikeFormula ? `'${text}` : text;
}

function escapeCell(value: string): string {
  const safe = neutralizeFormula(value);
  // Cells with a comma, a quote or a line break must be wrapped in quotes.
  // A quote inside a cell is written twice.
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

// "\uFEFF" at the start tells Excel the file is UTF-8, so names with accents look right.
export function toCsv(header: string[], rows: string[][]): string {
  const lines = [header, ...rows].map((row) => row.map(escapeCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
