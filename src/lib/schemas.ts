import { z } from "zod";

// Builds the rule for an id in a URL such as /products/5 or /events/2.
// `label` only changes the wording of the messages ("book", "event").
// URL parameters arrive as text, so we check the text, turn it into a number,
// then make sure it fits in a Postgres integer (otherwise the query would crash with a 500).
// We let TypeScript work out the return type here, because Zod's own type name is very long.
export function idParamSchema(label: string) {
  return z
    .string()
    .regex(/^[1-9]\d{0,9}$/, `The ${label} id must be a whole number like 5.`)
    .transform(Number)
    .pipe(z.number().max(2_147_483_647, `The ${label} id is too large.`));
}
