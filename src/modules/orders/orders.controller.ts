import type { RequestHandler } from "express";
import { AppError } from "../../lib/errors.js";
import { validateInput } from "../../lib/validate.js";
import { createOrderSchema, idempotencyKeySchema } from "./orders.schemas.js";
import * as ordersService from "./orders.service.js";

export const createOrder: RequestHandler = async (req, res) => {
  // requireAuth runs before this handler, so a user is always here.
  // The check is for TypeScript, and for the day someone forgets requireAuth on the route.
  const user = req.user;
  if (user === undefined) {
    throw new AppError(401, "UNAUTHENTICATED", "Please log in to continue.");
  }

  const input = validateInput(createOrderSchema, req.body);
  const idempotencyKey = validateInput(
    idempotencyKeySchema,
    req.get("Idempotency-Key"),
  );

  const { order, replayed } = await ordersService.createOrder(
    user.id,
    input,
    idempotencyKey,
  );

  // This answer is about one person's order, so it must not sit in a shared cache.
  res.set("Cache-Control", "no-store");

  if (replayed) {
    // Same answer as the first time, but 200 and a header, so the browser can tell.
    res.set("Idempotent-Replay", "true");
    res.status(200).json(order);
    return;
  }

  res.status(201).json(order);
};
