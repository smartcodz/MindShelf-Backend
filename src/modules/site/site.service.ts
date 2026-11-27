import { pool } from "../../db/pool.js";

export interface HeroImages {
  imageUrl: string;
  shelfImageUrls: string[];
}

const SHELF_KEYS = [
  "hero_shelf_image_1",
  "hero_shelf_image_2",
  "hero_shelf_image_3",
  "hero_shelf_image_4",
  "hero_shelf_image_5",
] as const;

export async function getHeroImages(): Promise<HeroImages> {
  const result = await pool.query<{ key: string; value: string }>(
    "SELECT key, value FROM site_settings WHERE key = ANY($1::text[])",
    [["hero_image_url", ...SHELF_KEYS]],
  );
  const values = new Map(result.rows.map(({ key, value }) => [key, value]));
  return {
    imageUrl: values.get("hero_image_url") ?? "",
    shelfImageUrls: SHELF_KEYS.map((key) => values.get(key) ?? ""),
  };
}

export async function setHeroImages(images: HeroImages): Promise<HeroImages> {
  const entries = [
    ["hero_image_url", images.imageUrl],
    ...SHELF_KEYS.map((key, index) => [key, images.shelfImageUrls[index] ?? ""]),
  ];
  await pool.query(
    `INSERT INTO site_settings (key, value)
     SELECT setting.key, setting.value FROM unnest($1::text[], $2::text[]) AS setting(key, value)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [entries.map(([key]) => key), entries.map(([, value]) => value)],
  );
  return images;
}
