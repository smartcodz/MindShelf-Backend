import { pool } from "../../db/pool.js";
import type { MindShelfEvent } from "../../types/event.js";

// The ONLY file in this module with SQL.
// - to_char(...) gives a plain "2026-12-05" text, so no JavaScript Date and no time zone surprises.
// - "spotsLeft" needs the double quotes, otherwise Postgres lower-cases it to spotsleft.

// upcomingFrom: "YYYY-MM-DD" keeps only events on or after that day. null keeps everything.
export async function findAllPublished(
  upcomingFrom: string | null,
): Promise<MindShelfEvent[]> {
  const result = await pool.query<MindShelfEvent>(
    `SELECT id, title, type, topic,
            to_char(event_date, 'YYYY-MM-DD') AS date,
            event_time AS time,
            venue, mode, price, description, image,
            spots_left AS "spotsLeft"
     FROM events
     WHERE is_published = true
       AND ($1::date IS NULL OR event_date >= $1::date)
     ORDER BY event_date, id`,
    [upcomingFrom],
  );
  return result.rows;
}

export async function findPublishedById(
  id: number,
): Promise<MindShelfEvent | null> {
  const result = await pool.query<MindShelfEvent>(
    `SELECT id, title, type, topic,
            to_char(event_date, 'YYYY-MM-DD') AS date,
            event_time AS time,
            venue, mode, price, description, image,
            spots_left AS "spotsLeft"
     FROM events
     WHERE id = $1 AND is_published = true`,
    [id],
  );
  return result.rows[0] ?? null;
}
