import { Router } from "express";
import { getHeroImage, updateHeroImage } from "./site.controller.js";
import { requireAdmin } from "../../middleware/requireAdmin.js";

export const siteRouter = Router();
siteRouter.get("/hero-image", getHeroImage);
siteRouter.put("/hero-image", ...requireAdmin, updateHeroImage);
