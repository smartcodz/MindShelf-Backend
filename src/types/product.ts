// The six allowed categories. Your database CHECK constraint uses the same list.
export const CATEGORIES = [
  "Christian Books",
  "Bibles",
  "Leadership",
  "Finance",
  "Marriage",
  "Self-Development",
] as const;

export type Category = (typeof CATEGORIES)[number];

// Exactly what the React app expects. Price is in whole naira.
export interface Product {
  id: number;
  name: string;
  price: number;
  category: Category;
  image: string;
  description: string;
  rating: number;
  stock: number;
}

// What an admin sends to add a book: everything except the id (the database makes it).
export type CreateProductInput = Omit<Product, "id">;

// What an admin sends to change a book: any of the fields, plus isActive
// (false = hidden from the public list, true = visible again).
export type UpdateProductInput = Partial<CreateProductInput> & {
  isActive?: boolean;
};

// What admin endpoints return: a Product plus whether it is visible to the public.
export interface AdminProduct extends Product {
  isActive: boolean;
}

// Which books to look for. `null` means "do not filter on this".
export interface ProductFilters {
  search: string | null;
  category: Category | null;
}

// Which slice of the matching books to return. limit null means "all of them".
export interface ProductPaging {
  limit: number | null;
  offset: number;
}

export interface ProductList {
  products: Product[];
  total: number; // how many books match, before paging
}

export interface AdminProductList {
  products: AdminProduct[];
  total: number;
}
