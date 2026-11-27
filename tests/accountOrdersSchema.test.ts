import { describe, expect, it } from "vitest";
import {
  listOrdersQuerySchema,
  orderReferenceParamSchema,
} from "../src/modules/account/accountOrders.schemas.js";

describe("orderReferenceParamSchema", () => {
  it("accepts a good reference", () => {
    const result = orderReferenceParamSchema.safeParse("MS-261120-4821");
    expect(result.success).toBe(true);
  });

  it("trims the reference and turns it into upper case", () => {
    const result = orderReferenceParamSchema.safeParse("  ms-261120-4821 ");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("MS-261120-4821");
    }
  });

  it("rejects a reference in the wrong format", () => {
    for (const reference of [
      "hello",
      "MS-2611-4821",
      "MS-261120-48",
      "261120-4821",
      "MS-261120-4821-1",
      "",
    ]) {
      expect(orderReferenceParamSchema.safeParse(reference).success).toBe(
        false,
      );
    }
  });
});

describe("listOrdersQuerySchema", () => {
  it("uses page 1 and 10 per page when nothing is sent", () => {
    const result = listOrdersQuerySchema.safeParse({});

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ page: 1, pageSize: 10 });
    }
  });

  it("turns the text into numbers", () => {
    const result = listOrdersQuerySchema.safeParse({
      page: "3",
      pageSize: "25",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ page: 3, pageSize: 25 });
    }
  });

  it("accepts the biggest page size and refuses one more", () => {
    expect(listOrdersQuerySchema.safeParse({ pageSize: "50" }).success).toBe(
      true,
    );
    expect(listOrdersQuerySchema.safeParse({ pageSize: "51" }).success).toBe(
      false,
    );
  });

  it("refuses a page that is not a positive whole number", () => {
    for (const page of ["0", "-1", "abc", "1.5", "", "1000000"]) {
      expect(listOrdersQuerySchema.safeParse({ page }).success).toBe(false);
    }
  });

  it("refuses a page size that is not a positive whole number", () => {
    for (const pageSize of ["0", "-5", "abc", "2.5", ""]) {
      expect(listOrdersQuerySchema.safeParse({ pageSize }).success).toBe(false);
    }
  });

  it("ignores query words it does not know", () => {
    const result = listOrdersQuerySchema.safeParse({ page: "2", _: "12345" });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ page: 2, pageSize: 10 });
    }
  });
});
