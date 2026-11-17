import { Router } from "express";
import { getEvent, listEvents } from "./events.controller.js";

export const eventsRouter = Router();

eventsRouter.get("/", listEvents);
eventsRouter.get("/:id", getEvent);
