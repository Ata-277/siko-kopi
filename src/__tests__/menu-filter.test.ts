import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import type { Product } from '@/data/products';
import { byKind, stockLevel, toggleFilter, usefulFilters } from '@/lib/menu-filter';

const menu = (id: number, name: string, rest: Partial<Product> = {}): Product => ({ id, name, description: '', price: 20000, image: '', category: 'kopi', ...rest });

describe('filter menu', () => {
  it('dingin dan panas saling menggantikan, yang lain tetap', () => {
    expect(toggleFilter(['promo', 'dingin'], 'panas')).toEqual(['promo', 'panas']);
    expect(toggleFilter(['panas'], 'panas')).toEqual([]);
  });
  it('hanya menawarkan filter yang mengubah daftar', () => {
    const list = [menu(1, 'Iced Latte'), menu(2, 'Americano', { originalPrice: 25000 })];
    expect(usefulFilters(list, [], [])).toEqual(['dingin', 'panas', 'promo', 'tanpa_susu']);
    expect(usefulFilters([menu(1, 'Iced Latte')], [], [])).toEqual([]);
  });
  it('filter yang sedang dipakai selalu bisa dilepas', () => {
    expect(usefulFilters([menu(1, 'Iced Latte')], [], ['panas'])).toEqual(['panas']);
  });
});

describe('daftar menu admin', () => {
  const p = (id: number, over: Partial<Product> = {}) => ({ id, name: `Menu ${id}`, description: '', price: 1, image: '', ...over }) as Product;
  it('menipis = sisa 5 atau kurang, tanpa kuota tidak pernah menipis', () => {
    expect([p(1), p(2, { stockLeft: 6 }), p(3, { stockLeft: 5 }), p(4, { stockLeft: 0, available: false }), p(5, { stockLeft: 3, available: false })].map(stockLevel)).toEqual(['ada', 'ada', 'menipis', 'habis', 'habis']);
  });
  it('dikelompokkan per jenis, yang tanpa jenis paling bawah', () => {
    expect(byKind([p(1), p(2, { category: 'teh' }), p(3, { category: 'kopi' }), p(4, { category: 'teh' })]).map((g) => [g.kind, g.items.map((x) => x.id)])).toEqual([['kopi', [3]], ['teh', [2, 4]], [null, [1]]]);
  });
});
