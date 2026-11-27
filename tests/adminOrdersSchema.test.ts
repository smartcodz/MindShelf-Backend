import { describe, expect, it } from "vitest";
import {
  adminListOrdersQuerySchema,
  updateOrderStatusBodySchema,
  verifyPaymentBodySchema,
} from "../src/modules/orders/adminOrders.schemas.js";

describe("verifyPaymentBodySchema", () => {
  it("accepts a good body and upper-cases the reference", () => {
    const result = verifyPaymentBodySchema.safeParse({
      bankReference: " nip-2611-abc123 ",
      amount: 12500,
      note: " GTBank, seen at 2pm ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.bankReference).toBe("NIP-2611-ABC123");
      expect(result.data.note).toBe("GTBank, seen at 2pm");
    }
  });

  it("refuses a bad amount", () => {
    for (const amount of [0, -5, 10.5, "12500", null]) {
      expect(
        verifyPaymentBodySchema.safeParse({ bankReference: "ABC123", amount })
          .success,
      ).toBe(false);
    }
  });

  it("refuses a short or odd bank reference", () => {
    for (const bankReference of ["abc", "", "ABC 123 456", "ABC123;DROP"]) {
      expect(
        verifyPaymentBodySchema.safeParse({ bankReference, amount: 1000 })
          .success,
      ).toBe(false);
    }
  });

  it("refuses unknown fields (nobody can send a status or an order id)", () => {
    expect(
      verifyPaymentBodySchema.safeParse({
        bankReference: "ABC123",
        amount: 1000,
        status: "verified",
      }).success,
    ).toBe(false);
  });

  it("refuses a note over 300 characters", () => {
    expect(
      verifyPaymentBodySchema.safeParse({
        bankReference: "ABC123",
        amount: 1000,
        note: "x".repeat(301),
      }).success,
    ).toBe(false);
  });
});

describe("updateOrderStatusBodySchema", () => {
  it("accepts the three admin statuses", () => {
    for (const status of ["ready_for_pickup", "collected", "cancelled"]) {
      expect(updateOrderStatusBodySchema.safeParse({ status }).success).toBe(
        true,
      );
    }
  });

  it("refuses paid and pending_payment", () => {
    for (const status of ["paid", "pending_payment", "delivered", ""]) {
      expect(updateOrderStatusBodySchema.safeParse({ status }).success).toBe(
        false,
      );
    }
  });
});

describe("adminListOrdersQuerySchema", () => {
  it("uses page 1 and 20 per page by default", () => {
    const result = adminListOrdersQuerySchema.safeParse({});

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ page: 1, pageSize: 20 });
    }
  });

  it("reads filters and upper-cases the reference", () => {
    const result = adminListOrdersQuerySchema.safeParse({
      status: "paid",
      branchId: "1",
      reference: "ms-2611",
      page: "2",
      pageSize: "100",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reference).toBe("MS-2611");
      expect(result.data.page).toBe(2);
      expect(result.data.pageSize).toBe(100);
    }
  });

  it("refuses a page size over 100, a wildcard and unknown words", () => {
    expect(
      adminListOrdersQuerySchema.safeParse({ pageSize: "101" }).success,
    ).toBe(false);
    expect(
      adminListOrdersQuerySchema.safeParse({ reference: "MS%" }).success,
    ).toBe(false);
    expect(adminListOrdersQuerySchema.safeParse({ color: "red" }).success).toBe(
      false,
    );
  });
});
