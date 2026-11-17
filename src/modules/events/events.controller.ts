import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  eventIdParamsSchema,
  listEventsQuerySchema,
} from "./events.schemas.js";
import * as eventsService from "./events.service.js";

export const listEvents: RequestHandler = async (req, res) => {
  const query = validateInput(listEventsQuerySchema, req.query);
  const events = await eventsService.listEvents(query);
  res.json(events);
};

export const getEvent: RequestHandler = async (req, res) => {
  const { id } = validateInput(eventIdParamsSchema, req.params);
  const event = await eventsService.getEvent(id);
  res.json(event);
};
