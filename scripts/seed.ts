import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { z } from "zod";
import { env } from "../src/config/env.js";

const seedFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "seed",
  "db.json",
);

// ---------- 1. Describe what a valid seed file looks like ----------
// Range rules (price not negative, rating 0 to 5...) are guarded by the database CHECK constraints.
// Here we only check the SHAPE, so a typo is caught before we touch the database.

const imageSchema = z
  .string()
  .max(500)
  .refine(
    (value) => value === "" || /^https?:\/\//.test(value),
    "must be empty or an http(s) link",
  );

const productSchema = z.strictObject({
  id: z.number().int().positive(),
  name: z.string(),
  price: z.number().int(),
  category: z.enum([
    "Christian Books",
    "Bibles",
    "Leadership",
    "Finance",
    "Marriage",
    "Self-Development",
  ]),
  image: imageSchema,
  description: z.string(),
  rating: z.number(),
  stock: z.number().int(),
});

const eventSchema = z.strictObject({
  id: z.number().int().positive(),
  title: z.string(),
  type: z.enum(["Seminar", "Training", "Conference", "Workshop"]),
  topic: z.enum([
    "Finance",
    "Marriage",
    "Relationships",
    "Personal Development",
    "Entrepreneurship",
  ]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must look like 2026-12-05"),
  time: z.string(),
  venue: z.string(),
  mode: z.enum(["In person", "Online"]),
  price: z.number().int(),
  description: z.string(),
  image: imageSchema,
  spotsLeft: z.number().int(),
});

const seedSchema = z.object({
  products: z.array(productSchema),
  events: z.array(eventSchema),
});

type SeedData = z.infer<typeof seedSchema>;

async function loadSeed(): Promise<SeedData> {
  const text = await readFile(seedFile, "utf8");
  const raw: unknown = JSON.parse(text);
  const result = seedSchema.safeParse(raw);

  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => ` - ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`seed/db.json is not valid:\n${lines.join("\n")}`);
  }
  return result.data;
}

// ---------- 2. Write it to the database ----------

// OVERRIDING SYSTEM VALUE lets us keep our own ids on an "ALWAYS" identity column.
// ON CONFLICT (id) DO UPDATE makes running the script twice safe (no duplicates).
const UPSERT_PRODUCT = `
  INSERT INTO products (id, name, price, category, image, description, rating, stock)
  OVERRIDING SYSTEM VALUE
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  ON CONFLICT (id) DO UPDATE SET
    name        = EXCLUDED.name,
    price       = EXCLUDED.price,
    category    = EXCLUDED.category,
    image       = EXCLUDED.image,
    description = EXCLUDED.description,
    rating      = EXCLUDED.rating,
    stock       = EXCLUDED.stock,
    updated_at  = now()
`;

const UPSERT_EVENT = `
  INSERT INTO events (id, title, type, topic, event_date, event_time, venue, mode,
                      price, description, image, capacity, spots_left)
  OVERRIDING SYSTEM VALUE
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
  ON CONFLICT (id) DO UPDATE SET
    title       = EXCLUDED.title,
    type        = EXCLUDED.type,
    topic       = EXCLUDED.topic,
    event_date  = EXCLUDED.event_date,
    event_time  = EXCLUDED.event_time,
    venue       = EXCLUDED.venue,
    mode        = EXCLUDED.mode,
    price       = EXCLUDED.price,
    description = EXCLUDED.description,
    image       = EXCLUDED.image,
    capacity    = EXCLUDED.capacity,
    spots_left  = EXCLUDED.spots_left,
    updated_at  = now()
`;

// After inserting ids by hand, move the "ticket machine" so the next automatic id is max(id) + 1.
// If a table were empty, the third argument (false) makes the next id start at 1.
function resetSequenceSql(table: "products" | "events"): string {
  return `
    SELECT setval(
      pg_get_serial_sequence('${table}', 'id'),
      COALESCE(MAX(id), 1),
      MAX(id) IS NOT NULL
    )
    FROM ${table}
  `;
}

function isMissingTable(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "42P01"
  );
}

async function seed(): Promise<void> {
  // The seed overwrites rows with the file's values (including stock), so never run it on production.
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to seed while NODE_ENV is production.");
  }

  // Check the file BEFORE opening a database connection.
  const data = await loadSeed();

  const client = new pg.Client({ connectionString: env.DATABASE_URL_DIRECT });
  await client.connect();

  try {
    await client.query("BEGIN");

    for (const product of data.products) {
      await client.query(UPSERT_PRODUCT, [
        product.id,
        product.name,
        product.price,
        product.category,
        product.image,
        product.description,
        product.rating,
        product.stock,
      ]);
    }

    for (const event of data.events) {
      await client.query(UPSERT_EVENT, [
        event.id,
        event.title,
        event.type,
        event.topic,
        event.date,
        event.time,
        event.venue,
        event.mode,
        event.price,
        event.description,
        event.image,
        event.spotsLeft, // capacity: the seed file has none, so we start with the spots it lists
        event.spotsLeft,
      ]);
    }

    await client.query(resetSequenceSql("products"));
    await client.query(resetSequenceSql("events"));

    await client.query("COMMIT");
    console.log(
      `Seeded ${data.products.length} books and ${data.events.length} events.`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    if (isMissingTable(error)) {
      throw new Error(
        "The tables do not exist yet. Run `npm run migrate` first.",
      );
    }
    throw error;
  } finally {
    await client.end();
  }
}

seed().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Seed stopped: ${message}`);
  process.exitCode = 1;
});
