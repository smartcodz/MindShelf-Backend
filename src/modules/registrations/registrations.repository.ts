import type { PoolClient } from "pg";
import type {
  EventRegistration,
  PaymentStatus,
  RegistrationStatus,
} from "../../types/registration.js";
import type { CreateRegistrationInput } from "./registrations.schemas.js";

// Every function here receives the transaction's `client`.
// If we used the shared `pool` instead, the query would run OUTSIDE the transaction
// and a ROLLBACK could not undo it.

export interface ClaimedEvent {
  price: number;
}

export interface EventAvailability {
  isPublished: boolean;
  isPast: boolean;
  spotsLeft: number;
}

// Takes one spot, but only if the event is published, not past and not full.
// It is ONE statement, so two people can never take the same last spot.
// Returns the event price, or null when no spot could be taken.
export async function claimSpot(
  client: PoolClient,
  eventId: number,
  today: string,
): Promise<ClaimedEvent | null> {
  const result = await client.query<ClaimedEvent>(
    `UPDATE events
     SET spots_left = spots_left - 1, updated_at = now()
     WHERE id = $1
       AND is_published = true
       AND spots_left > 0
       AND event_date >= $2::date
     RETURNING price`,
    [eventId, today],
  );
  return result.rows[0] ?? null;
}

// Only used AFTER claimSpot failed, to explain why.
export async function findEventAvailability(
  client: PoolClient,
  eventId: number,
  today: string,
): Promise<EventAvailability | null> {
  const result = await client.query<EventAvailability>(
    `SELECT is_published AS "isPublished",
            (event_date < $2::date) AS "isPast",
            spots_left AS "spotsLeft"
     FROM events
     WHERE id = $1`,
    [eventId, today],
  );
  return result.rows[0] ?? null;
}

// What pg really gives us: registered_at arrives as a JavaScript Date.
interface RegistrationRow {
  id: number;
  eventId: number;
  fullName: string;
  email: string;
  whatsappNumber: string;
  registeredAt: Date;
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
}

export async function insertRegistration(
  client: PoolClient,
  input: CreateRegistrationInput,
  paymentStatus: PaymentStatus,
): Promise<EventRegistration> {
  const result = await client.query<RegistrationRow>(
    `INSERT INTO registrations (event_id, full_name, email, whatsapp_number, payment_status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id,
               event_id AS "eventId",
               full_name AS "fullName",
               email,
               whatsapp_number AS "whatsappNumber",
               registered_at AS "registeredAt",
               status,
               payment_status AS "paymentStatus"`,
    [
      input.eventId,
      input.fullName,
      input.email,
      input.whatsappNumber,
      paymentStatus,
    ],
  );

  const row = result.rows[0];
  if (row === undefined) {
    throw new Error("INSERT into registrations returned no row.");
  }

  // Turn the Date into the ISO text the React app expects.
  return { ...row, registeredAt: row.registeredAt.toISOString() };
}
