import { describe, expect, it } from "vitest";
import { generateOrderReference } from "../src/lib/orderRef.js";

describe("generateOrderReference", () => {
  it("builds MS-YYMMDD-NNNN from the Lagos date and the random digits", () => {
    expect(generateOrderReference("2026-11-20", () => 4821)).toBe(
      "MS-261120-4821",
    );
  });

  it("pads small numbers with zeros", () => {
    expect(generateOrderReference("2026-11-20", () => 7)).toBe(
      "MS-261120-0007",
    );
    expect(generateOrderReference("2026-11-20", () => 0)).toBe(
      "MS-261120-0000",
    );
  });

  it("works with the default random source", () => {
    const reference = generateOrderReference("2027-01-05");
    expect(reference).toMatch(/^MS-270105-\d{4}$/);
  });

  it("throws when the date is not YYYY-MM-DD", () => {
    expect(() => generateOrderReference("20/11/2026")).toThrow();
    expect(() => generateOrderReference("")).toThrow();
  });
});
