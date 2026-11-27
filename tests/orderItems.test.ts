import { describe, expect, it } from "vitest";
import { mergeOrderItems } from "../src/lib/orderItems.js";

describe("mergeOrderItems", () => {
  it("adds up repeated books", () => {
    const merged = mergeOrderItems([
      { productId: 9, quantity: 1 },
      { productId: 9, quantity: 2 },
    ]);
    expect(merged).toEqual([{ productId: 9, quantity: 3 }]);
  });

  it("sorts by productId, smallest first", () => {
    const merged = mergeOrderItems([
      { productId: 21, quantity: 1 },
      { productId: 3, quantity: 2 },
      { productId: 9, quantity: 1 },
    ]);
    expect(merged.map((item) => item.productId)).toEqual([3, 9, 21]);
  });

  it("leaves a single line alone", () => {
    expect(mergeOrderItems([{ productId: 5, quantity: 4 }])).toEqual([
      { productId: 5, quantity: 4 },
    ]);
  });

  it("does not change the list it was given", () => {
    const original = [
      { productId: 2, quantity: 1 },
      { productId: 1, quantity: 1 },
    ];
    mergeOrderItems(original);
    expect(original.map((item) => item.productId)).toEqual([2, 1]);
  });
});
