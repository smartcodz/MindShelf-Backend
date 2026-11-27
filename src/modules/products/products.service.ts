import { AppError } from "../../lib/errors.js";
import type {
  AdminProduct,
  AdminProductList,
  CreateProductInput,
  Product,
  ProductFilters,
  ProductList,
  ProductPaging,
  UpdateProductInput,
} from "../../types/product.js";
import type { ListProductsQuery } from "./products.schemas.js";
import * as productsRepository from "./products.repository.js";

const DEFAULT_PAGE_SIZE = 12;

// Turns the checked query into the two things the repository needs.
// Rule: no page and no limit means "return everything that matches".
function toSearchPlan(query: ListProductsQuery): {
  filters: ProductFilters;
  paging: ProductPaging;
} {
  const filters: ProductFilters = {
    search: query.search ?? null,
    category: query.category ?? null,
  };

  const isPaged = query.page !== undefined || query.limit !== undefined;
  const limit = isPaged ? (query.limit ?? DEFAULT_PAGE_SIZE) : null;
  const page = query.page ?? 1;
  const paging: ProductPaging = {
    limit,
    offset: limit === null ? 0 : (page - 1) * limit,
  };

  return { filters, paging };
}

function bookNotFound(): AppError {
  return new AppError(404, "NOT_FOUND", "We could not find that book.");
}

// ---------- Public ----------

export async function listProducts(
  query: ListProductsQuery,
): Promise<ProductList> {
  const { filters, paging } = toSearchPlan(query);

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
    throw bookNotFound();
  }

  return product;
}

// ---------- Admin ----------

export async function listAdminProducts(
  query: ListProductsQuery,
): Promise<AdminProductList> {
  const { filters, paging } = toSearchPlan(query);

  const [products, total] = await Promise.all([
    productsRepository.findAdmin(filters, paging),
    productsRepository.countAdmin(filters),
  ]);

  return { products, total };
}

export function createProduct(
  input: CreateProductInput,
): Promise<AdminProduct> {
  return productsRepository.insert(input);
}

export async function updateProduct(
  id: number,
  changes: UpdateProductInput,
): Promise<AdminProduct> {
  const updated = await productsRepository.update(id, changes);

  if (updated === null) {
    throw bookNotFound();
  }

  return updated;
}

// "Delete" only hides the book. Books that appear in orders must never be erased.
export async function hideProduct(id: number): Promise<void> {
  const found = await productsRepository.hide(id);

  if (!found) {
    throw bookNotFound();
  }
}
