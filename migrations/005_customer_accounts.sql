-- Customers use the same users table as admins (the role column already allows 'customer').
ALTER TABLE users
  ADD COLUMN phone_number      text,
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN updated_at        timestamptz NOT NULL DEFAULT now();

-- A phone number is optional for admins, but when it exists it must look like +234 and a Nigerian mobile number.
ALTER TABLE users
  ADD CONSTRAINT users_phone_number_format
  CHECK (phone_number IS NULL OR phone_number ~ '^\+234[789][01]\d{8}$');

-- Admins were created by a script, so we trust their email. Customers must verify.
UPDATE users SET email_verified_at = created_at WHERE role = 'admin';

-- One table for every "secret link" we email: verify an email now, reset a password in the next step.
-- Only the SHA-256 hash of the token is stored, never the token.
CREATE TABLE user_action_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL CHECK (purpose IN ('email_verification', 'password_reset')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,                    -- set when the token is used (single use)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_action_tokens_user_idx ON user_action_tokens (user_id, purpose);