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
