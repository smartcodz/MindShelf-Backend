-- migrations/001_core.sql
-- Never edit this file after it has been applied. Make a new numbered file instead.

CREATE TABLE products (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  price       integer NOT NULL CHECK (price >= 0),            -- whole naira
  category    text NOT NULL CHECK (category IN
              ('Christian Books','Bibles','Leadership','Finance','Marriage','Self-Development')),
  image       text NOT NULL DEFAULT '',                       -- a URL, or '' (the site shows a fallback)
  description text NOT NULL,
  rating      numeric(2,1) NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
  stock       integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active   boolean NOT NULL DEFAULT true,                  -- false = hidden (soft delete)
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON products (category);

CREATE TABLE events (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title        text NOT NULL,
  type         text NOT NULL CHECK (type IN ('Seminar','Training','Conference','Workshop')),
  topic        text NOT NULL CHECK (topic IN
               ('Finance','Marriage','Relationships','Personal Development','Entrepreneurship')),
  event_date   date NOT NULL,                                 -- sent to the site as "YYYY-MM-DD"
  event_time   text NOT NULL,                                 -- display text such as "10:00 AM"
  venue        text NOT NULL,                                 -- address, or "Zoom" for online
  mode         text NOT NULL CHECK (mode IN ('In person','Online')),
  price        integer NOT NULL DEFAULT 0 CHECK (price >= 0), -- 0 means free
  description  text NOT NULL,
  image        text NOT NULL DEFAULT '',
  capacity     integer NOT NULL CHECK (capacity >= 0),
  spots_left   integer NOT NULL CHECK (spots_left >= 0),      -- sent to the site as spotsLeft
  is_published boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (spots_left <= capacity)
);
CREATE INDEX events_date_idx ON events (event_date);

CREATE TABLE registrations (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id        integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  full_name       text NOT NULL,
  email           text NOT NULL,
  whatsapp_number text NOT NULL,                              -- stored as +234XXXXXXXXXX
  status          text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  payment_status  text NOT NULL DEFAULT 'not_required'
                  CHECK (payment_status IN ('not_required','pending','paid')),
  registered_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registrations_event_idx ON registrations (event_id);
-- One confirmed registration per email per event:
CREATE UNIQUE INDEX registrations_event_email_uniq
  ON registrations (event_id, lower(email)) WHERE status = 'confirmed';

CREATE TABLE newsletter_subscribers (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL,
  subscribed_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX newsletter_email_uniq ON newsletter_subscribers (lower(email));