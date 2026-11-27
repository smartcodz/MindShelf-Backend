import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  createProductBodySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  updateProductBodySchema,
} from "./products.schemas.js";
import * as productsService from "./products.service.js";

// The controller speaks HTTP only: read the request, call ONE service function, send the answer.
// Express 5 passes a rejected promise to the errorHandler for us, so there is no try/catch here.

// ---------- Public ----------

export const listProducts: RequestHandler = async (req, res) => {
  const query = validateInput(listProductsQuerySchema, req.query);
  const { products, total } = await productsService.listProducts(query);

  // The body stays a plain array. The total travels in a header, so the React code keeps working.
  res.set("X-Total-Count", String(total));
  res.json(products);
};

export const getProduct: RequestHandler = async (req, res) => {
  const { id } = validateInput(productIdParamsSchema, req.params);
  const product = await productsService.getProduct(id);
  res.json(product);
};

// ---------- Admin (the routes put ...requireAdmin in front of these) ----------

export const listAdminProducts: RequestHandler = async (req, res) => {
  const query = validateInput(listProductsQuerySchema, req.query);
  const { products, total } = await productsService.listAdminProducts(query);

  res.set("X-Total-Count", String(total));
  res.json(products);
};

export const createProduct: RequestHandler = async (req, res) => {
  const input = validateInput(createProductBodySchema, req.body);
  const product = await productsService.createProduct(input);
  res.status(201).json(product);
};

export const updateProduct: RequestHandler = async (req, res) => {
  const { id } = validateInput(productIdParamsSchema, req.params);
  const changes = validateInput(updateProductBodySchema, req.body);
  const product = await productsService.updateProduct(id, changes);
  res.json(product);
};

export const hideProduct: RequestHandler = async (req, res) => {
  const { id } = validateInput(productIdParamsSchema, req.params);
  await productsService.hideProduct(id);
  res.status(204).end();
};
