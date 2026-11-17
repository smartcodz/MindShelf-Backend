import { z } from "zod";
import { idParamSchema } from "../../lib/schemas.js";

export const eventIdParamsSchema = z.strictObject({
  id: idParamSchema("event"),
});

// GET /events?upcoming=true   (strictObject: any other query parameter is rejected)
export const listEventsQuerySchema = z.strictObject({
  upcoming: z.enum(["true", "false"]).optional(),
});

export type ListEventsQuery = z.output<typeof listEventsQuerySchema>;
