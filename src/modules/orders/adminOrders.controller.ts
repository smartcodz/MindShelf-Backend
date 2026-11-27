import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import { currentUserId } from "../account/account.controller.js";
import {
  adminListOrdersQuerySchema,
  orderIdParamsSchema,
  updateOrderStatusBodySchema,
  verifyPaymentBodySchema,
} from "./adminOrders.schemas.js";
import * as adminOrdersService from "./adminOrders.service.js";

export const listAdminOrders: RequestHandler = async (req, res) => {
  const query = validateInput(adminListOrdersQuerySchema, req.query);
  const { items, total } = await adminOrdersService.listOrders(query);

  // Names and emails: nobody should cache this.
  res.set("Cache-Control", "no-store");
  res.set("X-Total-Count", String(total));
  res.json(items);
};

export const getAdminOrder: RequestHandler = async (req, res) => {
  const { id } = validateInput(orderIdParamsSchema, req.params);
  const order = await adminOrdersService.getOrder(id);

  res.set("Cache-Control", "no-store");
  res.json(order);
};

export const verifyAdminOrderPayment: RequestHandler = async (req, res) => {
  const { id } = validateInput(orderIdParamsSchema, req.params);
  const input = validateInput(verifyPaymentBodySchema, req.body);

  // The admin id comes from the verified token, never from the body.
  const order = await adminOrdersService.verifyPayment(
    id,
    currentUserId(req),
    input,
  );

  res.set("Cache-Control", "no-store");
  res.status(201).json(order);
};

export const updateAdminOrderStatus: RequestHandler = async (req, res) => {
  const { id } = validateInput(orderIdParamsSchema, req.params);
  const input = validateInput(updateOrderStatusBodySchema, req.body);

  const order = await adminOrdersService.changeStatus(
    id,
    currentUserId(req),
    input,
  );

  res.set("Cache-Control", "no-store");
  res.json(order);
};
