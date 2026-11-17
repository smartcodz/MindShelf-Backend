import type { RequestHandler } from "express";
import { validateInput } from "../../lib/validate.js";
import {
  listProductsQuerySchema,
  productIdParamsSchema,
} from "./products.schemas.js";
import * as productsService from "./products.service.js";

// The controller speaks HTTP only: read the request, call ONE service function, send the answer.
// Express 5 passes a rejected promise to the errorHandler for us, so there is no try/catch here.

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
