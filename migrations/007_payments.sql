-- migrations/007_payments.sql
-- Never edit this file after it has been applied. Make a new numbered file instead.

-- One row per payment attempt that an admin (or, later, a payment gateway) records.
-- A customer action can NEVER create a verified row: only the admin payment endpoint does.
CREATE TABLE payments (
  id                 integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id           integer NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  method             text NOT NULL CHECK (method IN ('bank_transfer', 'gateway')),
  amount             integer NOT NULL CHECK (amount > 0),         -- whole naira, must equal the order total (checked in the service)
  status             text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'verified', 'failed')),
  external_reference text NOT NULL CHECK (length(trim(external_reference)) > 0), -- the bank's reference or session number
  verified_by        integer REFERENCES users(id) ON DELETE RESTRICT,           -- the admin who checked the bank app
  verified_at        timestamptz,
  note               text,
  created_at         timestamptz NOT NULL DEFAULT now(),

  -- A verified payment always says WHEN. A verified bank transfer also says WHO.
  CONSTRAINT payments_verified_has_time
    CHECK (status <> 'verified' OR verified_at IS NOT NULL),
  CONSTRAINT payments_bank_transfer_has_verifier
    CHECK (method <> 'bank_transfer' OR status <> 'verified' OR verified_by IS NOT NULL)
);

CREATE INDEX payments_order_idx ON payments (order_id);

-- The same bank reference can never be used twice (upper and lower case count as the same).
CREATE UNIQUE INDEX payments_method_reference_uniq
  ON payments (method, lower(external_reference));

-- An order can have many attempts, but only ONE verified payment.
CREATE UNIQUE INDEX payments_one_verified_per_order
  ON payments (order_id) WHERE status = 'verified';