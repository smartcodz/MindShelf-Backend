import { describe, expect, it } from "vitest";
import {
  createOrderSchema,
  idempotencyKeySchema,
} from "../src/modules/orders/orders.schemas.js";

const validBody = {
  branchId: 1,
  items: [{ productId: 9, quantity: 2 }],
};

describe("createOrderSchema", () => {
  it("accepts a branch and items, and notes default to an empty text", () => {
    const result = createOrderSchema.safeParse(validBody);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        branchId: 1,
        notes: "",
        items: [{ productId: 9, quantity: 2 }],
      });
    }
  });

  it("merges repeated books and sorts them by id", () => {
    const result = createOrderSchema.safeParse({
      branchId: 1,
      items: [
        { productId: 9, quantity: 1 },
        { productId: 3, quantity: 2 },
        { productId: 9, quantity: 2 },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toEqual([
        { productId: 3, quantity: 2 },
        { productId: 9, quantity: 3 },
      ]);
    }
  });

  it("trims the notes", () => {
    const result = createOrderSchema.safeParse({
      ...validBody,
      notes: "  Collected by my brother  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.notes).toBe("Collected by my brother");
    }
  });

  it("refuses notes longer than 300 characters", () => {
    const result = createOrderSchema.safeParse({
      ...validBody,
      notes: "x".repeat(301),
    });
    expect(result.success).toBe(false);
  });

  it("refuses fields the browser must never send", () => {
    const extras: Record<string, unknown>[] = [
      { customer: { fullName: "Ada Okafor", whatsappNumber: "08031234567" } },
      { address: "12 Allen Avenue" },
      { city: "Ikeja" },
      { state: "Lagos" },
      { total: 1 },
      { userId: 1 },
      { status: "paid" },
    ];

    for (const extra of extras) {
      expect(
        createOrderSchema.safeParse({ ...validBody, ...extra }).success,
      ).toBe(false);
    }
  });

  it("refuses a price inside an item", () => {
    const result = createOrderSchema.safeParse({
      branchId: 1,
      items: [{ productId: 9, quantity: 1, price: 1 }],
    });
    expect(result.success).toBe(false);
  });

  it("refuses a missing or wrong branchId", () => {
    for (const branchId of [undefined, 0, -1, 1.5, "1", null]) {
      const result = createOrderSchema.safeParse({ ...validBody, branchId });
      expect(result.success).toBe(false);
    }
  });

  it("refuses an empty cart and more than 20 copies of one book", () => {
    expect(
      createOrderSchema.safeParse({ branchId: 1, items: [] }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        branchId: 1,
        items: [{ productId: 9, quantity: 21 }],
      }).success,
    ).toBe(false);
  });

  it("refuses repeated lines that add up to more than 20 copies", () => {
    const result = createOrderSchema.safeParse({
      branchId: 1,
      items: [
        { productId: 9, quantity: 15 },
        { productId: 9, quantity: 10 },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe("idempotencyKeySchema", () => {
  it("accepts a UUID", () => {
    const result = idempotencyKeySchema.safeParse(
      "3f0c2b8e-5d7a-4c1e-9b2a-7e4d6a1f8c20",
    );
    expect(result.success).toBe(true);
  });

  it("turns an upper case UUID into lower case", () => {
    const result = idempotencyKeySchema.safeParse(
      "3F0C2B8E-5D7A-4C1E-9B2A-7E4D6A1F8C20",
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("3f0c2b8e-5d7a-4c1e-9b2a-7e4d6a1f8c20");
    }
  });

  it("is required: a missing header is refused", () => {
    expect(idempotencyKeySchema.safeParse(undefined).success).toBe(false);
  });

  it("refuses text that is not a UUID", () => {
    for (const value of ["abc", "", "123"]) {
      expect(idempotencyKeySchema.safeParse(value).success).toBe(false);
    }
  });
});
