-- Never edit this file after it has been applied. Make a new numbered file instead.
CREATE TABLE site_settings (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO site_settings (key, value) VALUES ('hero_image_url', '')
ON CONFLICT (key) DO NOTHING;
