-- migrations/004_branches.sql
-- Never edit this file after it has been applied. Make a new numbered file instead.
-- (The migration runner already wraps this file in BEGIN and COMMIT.)

CREATE TABLE branches (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL CHECK (length(trim(name)) > 0),
  address_line  text NOT NULL,                      -- street address, for example "No 4 Bale Street, Ajegunle"
  city          text NOT NULL,
  state         text NOT NULL,
  phone         text NOT NULL,                      -- stored as +234XXXXXXXXXX
  email         text,                               -- optional
  opening_hours text NOT NULL,                      -- plain text for now, for example "Mon to Sat, 8am to 7pm"
  is_active     boolean NOT NULL DEFAULT true,      -- false = hidden from customers (a branch is never deleted)
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Two branches cannot share a name, ignoring upper and lower case.
CREATE UNIQUE INDEX branches_name_uniq ON branches (lower(name));

-- The first branch: the real shop. It runs here (and not in the seed script)
-- because the shop must exist in production too.
INSERT INTO branches (name, address_line, city, state, phone, opening_hours)
VALUES (
  'MindShelf Lagos',
  'No 4 Bale Street, Ajegunle',
  'Lagos',
  'Lagos',
  '+2348142846244',
  'Mon to Sat, 8am to 7pm'
);