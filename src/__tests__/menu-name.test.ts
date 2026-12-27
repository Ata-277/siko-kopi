import { describe, expect, it } from '@jest/globals';

import type { Product } from '@/data/products';
import { findNameClash } from '@/lib/menu-name';

const menu = ['Es Kopi Susu', 'Matcha Latte', 'Cappuccino', 'Es Kopi Aren', 'Kopi 1 Shot', 'Teh Tarik'].map((name, i) => ({ id: i + 1, name }) as Product);
const cek = (name: string, id: number | null = null) => {
  const c = findNameClash(name, id, menu);
  return c && `${c.kind}: ${c.product.name}`;
};

describe('nama menu kembar', () => {
  it('huruf besar, spasi, tanda baca, sambungan, dan urutan kata tidak bisa mengakali', () => {
    for (const n of ['es kopi susu', ' Es  Kopi   Susu ', 'Es Kopi-Susu', 'Kopi Susu Es', 'EsKopiSusu', 'Es Kopi Susu!']) expect(cek(n)).toBe('same: Es Kopi Susu');
  });
  it('salah ketik dan padanan kata cuma diingatkan', () => {
    expect(cek('Matcha Late')).toBe('similar: Matcha Latte');
    expect(cek('Macha Latte')).toBe('similar: Matcha Latte');
    expect(cek('Iced Coffee Milk')).toBe('similar: Es Kopi Susu');
    expect(cek('Cappucino')).toBe('similar: Cappuccino');
  });
  it('menu yang memang beda tidak diganggu', () => {
    for (const n of ['Es Kopi Susu Aren', 'Kopi Susu', 'Kopi 2 Shot', 'Teh Manis', 'Vanilla Latte', 'K', '--']) expect(cek(n)).toBeNull();
  });
  it('mengubah menu tidak bentrok dengan dirinya sendiri', () => {
    expect(cek('es kopi susu', 1)).toBeNull();
    expect(cek('Matcha Latte', 1)).toBe('same: Matcha Latte');
  });
});
