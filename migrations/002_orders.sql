-- migrations/002_orders.sql
CREATE TABLE orders (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference       text NOT NULL UNIQUE,                       -- MS-YYMMDD-NNNN, made by the SERVER
  idempotency_key text UNIQUE,                                -- stops double submits
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','paid','packed','delivered','cancelled')),
  customer_name   text NOT NULL,
  whatsapp_number text NOT NULL,                              -- +234XXXXXXXXXX
  email           text,
  address         text NOT NULL,
  city            text NOT NULL,
  state           text NOT NULL,
  notes           text,
  total           integer NOT NULL CHECK (total >= 0),        -- calculated by the SERVER
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_status_created_idx ON orders (status, created_at DESC);
CREATE INDEX orders_whatsapp_idx ON orders (whatsapp_number);

CREATE TABLE order_items (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id   integer NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_name text NOT NULL,                                 -- snapshot at order time
  unit_price   integer NOT NULL CHECK (unit_price >= 0),      -- snapshot at order time
  quantity     integer NOT NULL CHECK (quantity > 0),
  line_total   integer NOT NULL CHECK (line_total >= 0)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE TABLE order_status_history (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status     text NOT NULL,
  changed_by integer,                                         -- users.id, null for the customer
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order_idx ON order_status_history (order_id);