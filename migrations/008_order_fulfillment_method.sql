ALTER TABLE orders
  ADD COLUMN fulfillment_method text NOT NULL DEFAULT 'branch_pickup'
  CHECK (fulfillment_method IN ('branch_pickup', 'waybill'));
