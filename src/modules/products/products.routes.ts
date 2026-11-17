import { Router } from "express";
import { getProduct, listProducts } from "./products.controller.js";

export const productsRouter = Router();

// Paths here are relative to where the router is mounted (/api/v1/products).
productsRouter.get("/", listProducts);
productsRouter.get("/:id", getProduct);
