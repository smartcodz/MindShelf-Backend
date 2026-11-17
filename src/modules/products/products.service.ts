import { AppError } from "../../lib/errors.js";
import type {
  Product,
  ProductFilters,
  ProductList,
  ProductPaging,
} from "../../types/product.js";
import type { ListProductsQuery } from "./products.schemas.js";
import * as productsRepository from "./products.repository.js";

const DEFAULT_PAGE_SIZE = 12;

export async function listProducts(
  query: ListProductsQuery,
): Promise<ProductList> {
  const filters: ProductFilters = {
    search: query.search ?? null,
    category: query.category ?? null,
  };

  // Rule: no page and no limit means "return everything that matches".
  const isPaged = query.page !== undefined || query.limit !== undefined;
  const limit = isPaged ? (query.limit ?? DEFAULT_PAGE_SIZE) : null;
  const page = query.page ?? 1;
  const paging: ProductPaging = {
    limit,
    offset: limit === null ? 0 : (page - 1) * limit,
  };

  // The two queries do not depend on each other, so we run them at the same time.
  const [products, total] = await Promise.all([
    productsRepository.findActive(filters, paging),
    productsRepository.countActive(filters),
  ]);

  return { products, total };
}

export async function getProduct(id: number): Promise<Product> {
  const product = await productsRepository.findActiveById(id);

  if (product === null) {
    throw new AppError(404, "NOT_FOUND", "We could not find that book.");
  }

  return product;
}
