import type { RequestHandler } from "express";
import { z } from "zod";
import { validateInput } from "../../lib/validate.js";
import * as siteService from "./site.service.js";

const imageUrlSchema = z.string().trim().max(2048).refine(
  (value) => value === "" || /^https?:\/\//i.test(value),
  "Enter an image URL beginning with http:// or https://.",
);
const heroImagesSchema = z.strictObject({
  imageUrl: imageUrlSchema,
  shelfImageUrls: z.array(imageUrlSchema).length(5),
});

export const getHeroImage: RequestHandler = async (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await siteService.getHeroImages());
};

export const updateHeroImage: RequestHandler = async (req, res) => {
  const input = validateInput(heroImagesSchema, req.body);
  res.set("Cache-Control", "no-store");
  res.json(await siteService.setHeroImages(input));
};
