import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { applyPromos, discountPercent, hasPriceChanged, upcomingPromos } from '@/lib/promo';

const kopi = { id: 1, name: 'Es Kopi Susu', description: '', price: 18000, image: '' };
const teh = { id: 2, name: 'Teh Tarik', description: '', price: 15000, image: '' };

describe('promo hari ini', () => {
  it('memberi harga diskon hanya ke menu yang promo', () => {
    const [a, b] = applyPromos([kopi, teh], new Map([[1, 14400]]));
    expect(a).toMatchObject({ price: 14400, originalPrice: 18000 });
    expect(discountPercent(a)).toBe(20);
    expect(b).toEqual(teh);
    expect(applyPromos([kopi], null)).toEqual([kopi]);
  });
  it('giliran berikutnya menyambung dari menu hari ini dan berputar ke awal', () => {
    const menu = Array.from({ length: 12 }, (_, i) => ({ ...kopi, id: i + 1 }));
    const ids = (promo: number[], all = menu) => upcomingPromos(applyPromos(all, new Map(promo.map((id) => [id, 14400]))), 3).map((day) => day.map((p) => p.id));
    expect(ids([7, 8, 9])).toEqual([[10, 11, 12], [1, 2, 3], [4, 5, 6]]);
    // Jumlah menu bukan kelipatan tiga: hari ini boleh melewati ujung daftar.
    expect(ids([10, 1, 2], menu.slice(0, 10))).toEqual([[3, 4, 5], [6, 7, 8], [9, 10, 1]]);
    expect(ids([])).toEqual([]);
    expect(ids([1, 2, 3], menu.slice(0, 3))).toEqual([]);
  });
  it('mendeteksi promo yang sudah berganti hari', () => {
    const cart = applyPromos([kopi, teh], new Map([[1, 14400]]));
    expect(hasPriceChanged(cart, new Map([[1, 14400]]))).toBe(false);
    expect(hasPriceChanged(cart, new Map([[2, 12000]]))).toBe(true);
  });
});
