-- Never edit this file after it has been applied. Make a new numbered file instead.
INSERT INTO site_settings (key, value) VALUES
  ('hero_shelf_image_1', ''),
  ('hero_shelf_image_2', ''),
  ('hero_shelf_image_3', ''),
  ('hero_shelf_image_4', ''),
  ('hero_shelf_image_5', '')
ON CONFLICT (key) DO NOTHING;
