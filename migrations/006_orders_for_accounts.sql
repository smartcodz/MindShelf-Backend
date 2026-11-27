-- migrations/006_orders_for_accounts.sql
-- Never edit this file after it has been applied. Make a new numbered file instead.
-- (The migration runner already wraps this file in BEGIN and COMMIT.)

-- GUARD: old orders have no owner and no pickup branch, and we refuse to invent them.
-- If this stops, clear the TEST orders first (the checkpoint in the lesson shows how).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM orders) THEN
    RAISE EXCEPTION 'The orders table still has rows. Clear the test orders first (see the lesson), then run the migration again.';
  END IF;
END $$;

-- Every order now belongs to a customer and goes to one pickup branch.
-- RESTRICT: a user or branch that has orders can never be deleted (a branch is deactivated instead).
-- expires_at: when an unpaid order is cancelled automatically (Step 3). It only matters while
-- the status is pending_payment.
ALTER TABLE orders
  ADD COLUMN user_id    integer     NOT NULL REFERENCES users(id)    ON DELETE RESTRICT,
  ADD COLUMN branch_id  integer     NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  ADD COLUMN expires_at timestamptz NOT NULL;

-- New status words. "delivered" suggested a delivery service, and we only do pickup.
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending_payment', 'paid', 'ready_for_pickup', 'collected', 'cancelled'));
ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'pending_payment';

-- Idempotency keys used to be unique for the WHOLE table, so one customer could replay another
-- customer's key and receive their order. Now a key is unique PER USER.
ALTER TABLE orders DROP CONSTRAINT orders_idempotency_key_key;
CREATE UNIQUE INDEX orders_user_idempotency_uniq ON orders (user_id, idempotency_key);

-- We no longer collect a delivery address. The columns stay (optional) until migration 008 drops them,
-- so the running code never breaks in one big jump.
ALTER TABLE orders
  ALTER COLUMN address DROP NOT NULL,
  ALTER COLUMN city    DROP NOT NULL,
  ALTER COLUMN state   DROP NOT NULL;

-- "My orders" page: one customer's orders, newest first.
CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC);

-- Admin filter by pickup branch.
CREATE INDEX orders_branch_idx ON orders (branch_id);

-- The expiry job only looks at unpaid orders, so the index only holds those rows.
CREATE INDEX orders_pending_expiry_idx ON orders (expires_at) WHERE status = 'pending_payment';