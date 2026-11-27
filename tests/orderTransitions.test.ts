import { describe, expect, it } from "vitest";
import { canMoveOrder } from "../src/lib/orderTransitions.js";

describe("canMoveOrder", () => {
  it("allows the normal path", () => {
    expect(canMoveOrder("pending_payment", "paid")).toBe(true);
    expect(canMoveOrder("paid", "ready_for_pickup")).toBe(true);
    expect(canMoveOrder("ready_for_pickup", "collected")).toBe(true);
  });

  it("allows cancelling before collection", () => {
    expect(canMoveOrder("pending_payment", "cancelled")).toBe(true);
    expect(canMoveOrder("paid", "cancelled")).toBe(true);
    expect(canMoveOrder("ready_for_pickup", "cancelled")).toBe(true);
  });

  it("does not allow skipping steps", () => {
    expect(canMoveOrder("pending_payment", "ready_for_pickup")).toBe(false);
    expect(canMoveOrder("pending_payment", "collected")).toBe(false);
    expect(canMoveOrder("paid", "collected")).toBe(false);
  });

  it("does not allow going backwards", () => {
    expect(canMoveOrder("paid", "pending_payment")).toBe(false);
    expect(canMoveOrder("collected", "ready_for_pickup")).toBe(false);
  });

  it("never leaves a final status", () => {
    for (const to of [
      "pending_payment",
      "paid",
      "ready_for_pickup",
      "collected",
      "cancelled",
    ] as const) {
      expect(canMoveOrder("collected", to)).toBe(false);
      expect(canMoveOrder("cancelled", to)).toBe(false);
    }
  });
});
