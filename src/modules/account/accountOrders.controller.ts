import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import { currentUserId } from "./account.controller.js";
import {
  listOrdersQuerySchema,
  orderReferenceParamSchema,
} from "./accountOrders.schemas.js";
import * as accountOrdersService from "./accountOrders.service.js";

export const listMyOrders: RequestHandler = async (req, res) => {
  const query = validateInput(listOrdersQuerySchema, req.query);

  const { items, total } = await accountOrdersService.listMyOrders(
    currentUserId(req),
    query,
  );

  // Personal data must not be cached. The total lets React build page buttons.
  res.set("Cache-Control", "no-store");
  res.set("X-Total-Count", String(total));
  res.json(items);
};

export const getMyOrder: RequestHandler = async (req, res) => {
  const reference = validateInput(
    orderReferenceParamSchema,
    req.params.reference,
  );

  const order = await accountOrdersService.getMyOrder(
    currentUserId(req),
    reference,
  );

  res.set("Cache-Control", "no-store");
  res.json(order);
};
