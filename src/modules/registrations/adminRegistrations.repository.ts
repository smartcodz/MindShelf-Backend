import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import type {
  AdminRegistration,
  PaymentStatus,
  RegistrationStatus,
} from "../../types/registration.js";
import type { UpdateRegistrationBody } from "./adminRegistrations.schemas.js";

// The ONLY file in the admin registrations module with SQL.

export interface AdminRegistrationFilters {
  eventId: number | null;
  status: RegistrationStatus | null;
  paymentStatus: PaymentStatus | null;
}

export interface EventOfRegistration {
  eventId: number;
  price: number;
}

// What pg really gives us: registered_at arrives as a JavaScript Date.
interface AdminRegistrationRow extends Omit<AdminRegistration, "registeredAt"> {
  registeredAt: Date;
}

function toAdminRegistration(row: AdminRegistrationRow): AdminRegistration {
  return { ...row, registeredAt: row.registeredAt.toISOString() };
}

// "r" is the registration, "e" is its event.
const SELECT_COLUMNS = `r.id,
  r.event_id AS "eventId",
  e.title AS "eventTitle",
  r.full_name AS "fullName",
  r.email,
  r.whatsapp_number AS "whatsappNumber",
  r.registered_at AS "registeredAt",
  r.status,
  r.payment_status AS "paymentStatus"`;

// ---------- Read ----------

// Every filter is "ignored when NULL". Newest registrations first.
export async function findAll(
  filters: AdminRegistrationFilters,
): Promise<AdminRegistration[]> {
  const result = await pool.query<AdminRegistrationRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM registrations r
     JOIN events e ON e.id = r.event_id
     WHERE ($1::int IS NULL OR r.event_id = $1)
       AND ($2::text IS NULL OR r.status = $2)
       AND ($3::text IS NULL OR r.payment_status = $3)
     ORDER BY r.registered_at DESC, r.id DESC`,
    [filters.eventId, filters.status, filters.paymentStatus],
  );
  return result.rows.map(toAdminRegistration);
}

// ---------- Write (these receive the transaction's client) ----------

// Step 1 of an update: lock the EVENT row first.
// The public registration code locks the event and then touches registrations.
// We use the same order, so the two can never wait for each other forever (a deadlock).
// Returns null when the registration does not exist.
export async function lockEventOfRegistration(
  client: PoolClient,
  registrationId: number,
): Promise<EventOfRegistration | null> {
  const result = await client.query<EventOfRegistration>(
    `SELECT e.id AS "eventId", e.price
     FROM events e
     WHERE e.id = (SELECT event_id FROM registrations WHERE id = $1)
     FOR UPDATE`,
    [registrationId],
  );
  return result.rows[0] ?? null;
}

// Step 2: lock the registration and read its current status.
export async function lockRegistrationStatus(
  client: PoolClient,
  registrationId: number,
): Promise<RegistrationStatus | null> {
  const result = await client.query<{ status: RegistrationStatus }>(
    `SELECT status FROM registrations WHERE id = $1 FOR UPDATE`,
    [registrationId],
  );
  return result.rows[0]?.status ?? null;
}

// Cancelling gives the spot back. "spots_left < capacity" stops it from ever going above the capacity.
export async function releaseSpot(
  client: PoolClient,
  eventId: number,
): Promise<void> {
  await client.query(
    `UPDATE events
     SET spots_left = spots_left + 1, updated_at = now()
     WHERE id = $1 AND spots_left < capacity`,
    [eventId],
  );
}

// Re-confirming takes a spot again. Returns false when the event is full.
// (An admin may re-confirm for an unpublished event, so we do not check is_published here.)
export async function takeSpot(
  client: PoolClient,
  eventId: number,
): Promise<boolean> {
  const result = await client.query(
    `UPDATE events
     SET spots_left = spots_left - 1, updated_at = now()
     WHERE id = $1 AND spots_left > 0`,
    [eventId],
  );
  return (result.rowCount ?? 0) > 0;
}

// Changes only the fields that were sent, then returns the row with the event title.
// If the unique index rejects a second confirmed registration for the same email, it throws.
export async function update(
  client: PoolClient,
  registrationId: number,
  changes: UpdateRegistrationBody,
): Promise<AdminRegistration> {
  const result = await client.query<AdminRegistrationRow>(
    `WITH updated AS (
       UPDATE registrations SET
         status         = COALESCE($2, status),
         payment_status = COALESCE($3, payment_status)
       WHERE id = $1
       RETURNING *
     )
     SELECT ${SELECT_COLUMNS}
     FROM updated r
     JOIN events e ON e.id = r.event_id`,
    [registrationId, changes.status ?? null, changes.paymentStatus ?? null],
  );

  const row = result.rows[0];
  if (row === undefined) {
    throw new Error("UPDATE registrations returned no row for a locked row.");
  }
  return toAdminRegistration(row);
}
