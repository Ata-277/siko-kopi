import { Category, CATEGORY_LABEL, isIced, Product } from '@/data/products';
import { usesMilk } from '@/lib/racikan';

export type Filter = 'dingin' | 'panas' | 'promo' | 'laris' | 'tanpa_susu' | 'ada';
export const FILTER_LABEL: Record<Filter, string> = {
  dingin: 'Dingin', panas: 'Panas', promo: 'Promo', laris: 'Terlaris', tanpa_susu: 'Tanpa susu', ada: 'Tersedia',
};
const FILTERS = Object.keys(FILTER_LABEL) as Filter[];
// Tidak ada minuman yang dingin sekaligus panas: memilih yang satu melepas yang lain.
const OPPOSITE: Partial<Record<Filter, Filter>> = { dingin: 'panas', panas: 'dingin' };

export function matchesFilter(f: Filter, p: Product, popularIds: number[]): boolean {
  switch (f) {
    case 'dingin':
      return isIced(p);
    case 'panas':
      return !isIced(p) && p.category !== 'makanan' && p.category !== 'merch';
    case 'promo':
      return !!p.originalPrice;
    case 'laris':
      return popularIds.includes(p.id);
    case 'tanpa_susu':
      return !usesMilk(p);
    case 'ada':
      return p.available !== false;
  }
}

export const toggleFilter = (current: Filter[], f: Filter): Filter[] =>
  current.includes(f) ? current.filter((x) => x !== f) : [...current.filter((x) => x !== OPPOSITE[f]), f];

// Hanya filter yang benar-benar mengubah daftar ini, ditambah yang sedang dipakai supaya bisa dilepas.
export const usefulFilters = (products: Product[], popularIds: number[], active: Filter[]): Filter[] =>
  FILTERS.filter((f) => {
    const count = products.filter((p) => matchesFilter(f, p, popularIds)).length;
    return active.includes(f) || (count > 0 && count < products.length);
  });

// ---------- Admin ----------
export const LOW_STOCK = 5;
export type StockLevel = 'habis' | 'menipis' | 'ada';
export const stockLevel = (p: Pick<Product, 'available' | 'stockLeft'>): StockLevel =>
  p.available === false ? 'habis' : (p.stockLeft ?? Infinity) <= LOW_STOCK ? 'menipis' : 'ada';

// Dikelompokkan dan diurutkan seperti di menu pelanggan. Yang belum punya jenis paling bawah.
export const byKind = (products: Product[]): { kind: Category | null; items: Product[] }[] =>
  [...(Object.keys(CATEGORY_LABEL) as Category[]), null]
    .map((kind) => ({ kind, items: products.filter((p) => (p.category ?? null) === kind) }))
    .filter((g) => g.items.length > 0);
