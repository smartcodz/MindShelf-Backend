import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import type { AdminEvent } from "../../types/event.js";
import type {
  CreateEventBody,
  UpdateEventBody,
} from "./adminEvents.schemas.js";

// The ONLY file in the admin events module with SQL.
const ADMIN_COLUMNS = `id, title, type, topic,
  to_char(event_date, 'YYYY-MM-DD') AS date,
  event_time AS time,
  venue, mode, price, description, image,
  spots_left AS "spotsLeft",
  capacity,
  is_published AS "isPublished"`;

export interface LockedEvent {
  capacity: number;
  spotsLeft: number;
}

// ---------- Read ----------

// Every event, hidden ones included. Newest dates first.
export async function findAll(): Promise<AdminEvent[]> {
  const result = await pool.query<AdminEvent>(
    `SELECT ${ADMIN_COLUMNS}
     FROM events
     ORDER BY event_date DESC, id DESC`,
  );
  return result.rows;
}

// ---------- Write ----------

// A new event starts with every spot free: spots_left = capacity (that is why $11 appears twice).
export async function insert(
  input: CreateEventBody,
  isPublished: boolean,
): Promise<AdminEvent> {
  const result = await pool.query<AdminEvent>(
    `INSERT INTO events
       (title, type, topic, event_date, event_time, venue, mode, price,
        description, image, capacity, spots_left, is_published)
     VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $11, $12)
     RETURNING ${ADMIN_COLUMNS}`,
    [
      input.title,
      input.type,
      input.topic,
      input.date,
      input.time,
      input.venue,
      input.mode,
      input.price,
      input.description,
      input.image,
      input.capacity,
      isPublished,
    ],
  );

  const created = result.rows[0];
  if (created === undefined) {
    throw new Error("INSERT INTO events returned no row.");
  }
  return created;
}

// Reads the capacity and the free spots AND locks the row until COMMIT.
// While we hold the lock, a visitor's registration for this event waits, so the numbers cannot move.
export async function lockEvent(
  client: PoolClient,
  id: number,
): Promise<LockedEvent | null> {
  const result = await client.query<LockedEvent>(
    `SELECT capacity, spots_left AS "spotsLeft"
     FROM events
     WHERE id = $1
     FOR UPDATE`,
    [id],
  );
  return result.rows[0] ?? null;
}

// ONE statement changes only the fields that were sent (NULL means "not sent").
// None of these columns can be NULL, so COALESCE is safe.
// spotsLeft is already worked out by the service (null = leave it alone).
export async function update(
  client: PoolClient,
  id: number,
  changes: UpdateEventBody,
  spotsLeft: number | null,
): Promise<AdminEvent> {
  const result = await client.query<AdminEvent>(
    `UPDATE events SET
       title        = COALESCE($2, title),
       type         = COALESCE($3, type),
       topic        = COALESCE($4, topic),
       event_date   = COALESCE($5::date, event_date),
       event_time   = COALESCE($6, event_time),
       venue        = COALESCE($7, venue),
       mode         = COALESCE($8, mode),
       price        = COALESCE($9, price),
       description  = COALESCE($10, description),
       image        = COALESCE($11, image),
       capacity     = COALESCE($12, capacity),
       spots_left   = COALESCE($13::int, spots_left),
       is_published = COALESCE($14, is_published),
       updated_at   = now()
     WHERE id = $1
     RETURNING ${ADMIN_COLUMNS}`,
    [
      id,
      changes.title ?? null,
      changes.type ?? null,
      changes.topic ?? null,
      changes.date ?? null,
      changes.time ?? null,
      changes.venue ?? null,
      changes.mode ?? null,
      changes.price ?? null,
      changes.description ?? null,
      changes.image ?? null,
      changes.capacity ?? null,
      spotsLeft,
      changes.isPublished ?? null,
    ],
  );

  const updated = result.rows[0];
  if (updated === undefined) {
    throw new Error("UPDATE events returned no row for a locked event.");
  }
  return updated;
}

// Real delete. Postgres refuses (foreign key) when registrations point to the event.
// Returns false when no event has this id.
export async function remove(id: number): Promise<boolean> {
  const result = await pool.query(`DELETE FROM events WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}
