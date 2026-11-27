import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  adminEventIdParamsSchema,
  createEventBodySchema,
  listAdminEventsQuerySchema,
  updateEventBodySchema,
} from "./adminEvents.schemas.js";
import * as adminEventsService from "./adminEvents.service.js";

// Speaks HTTP only. The routes put ...requireAdmin in front of all of these.

export const listAdminEvents: RequestHandler = async (req, res) => {
  validateInput(listAdminEventsQuerySchema, req.query);
  const events = await adminEventsService.listAdminEvents();
  res.json(events);
};

export const createEvent: RequestHandler = async (req, res) => {
  const input = validateInput(createEventBodySchema, req.body);
  const event = await adminEventsService.createEvent(input);
  res.status(201).json(event);
};

export const updateEvent: RequestHandler = async (req, res) => {
  const { id } = validateInput(adminEventIdParamsSchema, req.params);
  const changes = validateInput(updateEventBodySchema, req.body);
  const event = await adminEventsService.updateEvent(id, changes);
  res.json(event);
};

export const deleteEvent: RequestHandler = async (req, res) => {
  const { id } = validateInput(adminEventIdParamsSchema, req.params);
  await adminEventsService.deleteEvent(id);
  res.status(204).end();
};
