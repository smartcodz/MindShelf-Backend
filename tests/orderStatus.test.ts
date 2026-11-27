import { describe, expect, it } from "vitest";
import {
  ORDER_STATUS_LABELS,
  assertCanChangeStatusByHand,
  assertCanTransition,
  canTransition,
  getAllowedNext,
  getPaymentState,
  isFinalStatus,
  requiresVerifiedPayment,
  restoresStock,
} from "../src/lib/orderStatus.js";
import { ORDER_STATUSES, type OrderStatus } from "../src/types/order.js";

describe("canTransition", () => {
  const allowed: [OrderStatus, OrderStatus][] = [
    ["pending_payment", "paid"],
    ["pending_payment", "cancelled"],
    ["paid", "ready_for_pickup"],
    ["paid", "cancelled"],
    ["ready_for_pickup", "collected"],
    ["ready_for_pickup", "cancelled"],
  ];

  const refused: [OrderStatus, OrderStatus][] = [
    ["pending_payment", "ready_for_pickup"],
    ["pending_payment", "collected"],
    ["pending_payment", "pending_payment"],
    ["paid", "pending_payment"],
    ["paid", "collected"],
    ["ready_for_pickup", "paid"],
    ["collected", "cancelled"],
    ["collected", "pending_payment"],
    ["cancelled", "pending_payment"],
    ["cancelled", "paid"],
  ];

  it.each(allowed)("allows %s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each(refused)("refuses %s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it("allows exactly the six moves above and nothing else (all 25 pairs)", () => {
    const allowedKeys = new Set(allowed.map(([from, to]) => `${from}>${to}`));

    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(canTransition(from, to)).toBe(allowedKeys.has(`${from}>${to}`));
      }
    }
  });
});

describe("getAllowedNext and isFinalStatus", () => {
  it("lists the next steps of an open order", () => {
    expect(getAllowedNext("pending_payment")).toEqual(["paid", "cancelled"]);
    expect(getAllowedNext("paid")).toEqual(["ready_for_pickup", "cancelled"]);
  });

  it("treats collected and cancelled as final", () => {
    expect(isFinalStatus("collected")).toBe(true);
    expect(isFinalStatus("cancelled")).toBe(true);
    expect(isFinalStatus("pending_payment")).toBe(false);
    expect(isFinalStatus("ready_for_pickup")).toBe(false);
  });
});

describe("restoresStock", () => {
  it("is true only when the order is cancelled", () => {
    expect(restoresStock("cancelled")).toBe(true);
    expect(restoresStock("paid")).toBe(false);
    expect(restoresStock("collected")).toBe(false);
  });
});

describe("requiresVerifiedPayment", () => {
  it("is true only for the paid status", () => {
    expect(requiresVerifiedPayment("paid")).toBe(true);
    for (const status of ORDER_STATUSES) {
      if (status !== "paid") {
        expect(requiresVerifiedPayment(status)).toBe(false);
      }
    }
  });
});

describe("getPaymentState", () => {
  it("shows unpaid only while the order awaits payment", () => {
    expect(getPaymentState("pending_payment")).toBe("unpaid");
  });

  it("shows paid for every status after payment", () => {
    expect(getPaymentState("paid")).toBe("paid");
    expect(getPaymentState("ready_for_pickup")).toBe("paid");
    expect(getPaymentState("collected")).toBe("paid");
  });

  it("shows cancelled for a cancelled order", () => {
    expect(getPaymentState("cancelled")).toBe("cancelled");
  });
});

describe("ORDER_STATUS_LABELS", () => {
  it("has a label for every status and no extra ones", () => {
    expect(Object.keys(ORDER_STATUS_LABELS).sort()).toEqual(
      [...ORDER_STATUSES].sort(),
    );
  });
});

describe("assertCanTransition", () => {
  it("does nothing for an allowed move", () => {
    expect(() => assertCanTransition("pending_payment", "paid")).not.toThrow();
  });

  it("throws a 409 INVALID_STATUS_TRANSITION for a refused move", () => {
    expect(() => assertCanTransition("collected", "pending_payment")).toThrow(
      expect.objectContaining({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
      }),
    );
  });
});

describe("assertCanChangeStatusByHand", () => {
  it("allows the normal staff moves", () => {
    expect(() =>
      assertCanChangeStatusByHand("paid", "ready_for_pickup"),
    ).not.toThrow();
    expect(() =>
      assertCanChangeStatusByHand("ready_for_pickup", "collected"),
    ).not.toThrow();
    expect(() =>
      assertCanChangeStatusByHand("pending_payment", "cancelled"),
    ).not.toThrow();
  });

  it("refuses pending_payment -> paid: only a verified payment may do that", () => {
    expect(() =>
      assertCanChangeStatusByHand("pending_payment", "paid"),
    ).toThrow(
      expect.objectContaining({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
      }),
    );
  });

  it("still refuses moves that the machine does not allow", () => {
    expect(() => assertCanChangeStatusByHand("collected", "cancelled")).toThrow(
      expect.objectContaining({ status: 409 }),
    );
  });
});
