import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { defaultRacikan, describeRacikan, lineKey, MenuOption, optionsFor, optionsPrice, racikanFromOrder, toggleOption, allergyMatches } from '@/lib/racikan';

const opt = (key: string, label: string, price = 0, is_default = false): MenuOption => ({
  key, label, price, is_default, group_key: key.split(':')[0] as MenuOption['group_key'], group_label: key.split(':')[0],
});
const ALL = [
  opt('suhu:panas', 'Panas'), opt('suhu:dingin', 'Dingin'),
  opt('ukuran:regular', 'Regular', 0, true), opt('ukuran:large', 'Large', 4000),
  opt('gula:normal', 'Normal', 0, true), opt('gula:50', '50%'),
  opt('susu:fresh', 'Susu segar', 0, true), opt('susu:oat', 'Oat', 6000),
  opt('tambahan:extra_shot', 'Extra shot', 5000), opt('tambahan:cincau', 'Cincau', 4000),
];
const menu = (id: number, name: string, description = '') => ({ id, name, description, price: 20000, image: '' });
const latte = menu(1, 'Iced Latte', 'Espresso dengan susu dingin.');
const keys = (p: ReturnType<typeof menu>) => optionsFor(p, ALL).map((o) => o.key);

describe('racikan', () => {
  it('hanya menawarkan pilihan yang masuk akal untuk menunya', () => {
    expect(keys(latte)).not.toContain('suhu:panas');
    expect(keys(menu(2, 'Kopi Tubruk'))).not.toContain('suhu:dingin');
    expect(keys(menu(3, 'Americano', 'Espresso ditambah air panas.'))).not.toContain('susu:oat');
    expect(keys(menu(4, 'Teh Tarik'))).not.toContain('tambahan:extra_shot');
    expect(keys(menu(5, 'Butter Croissant'))).toEqual([]);
  });
  it('racikan standar: satu pilihan per grup, tanpa biaya', () => {
    const d = defaultRacikan(latte, ALL);
    expect(d.options).toEqual(['suhu:dingin', 'ukuran:regular', 'gula:normal', 'susu:fresh']);
    expect(optionsPrice(d.options, ALL)).toBe(0);
    expect(defaultRacikan(menu(6, 'Cappuccino'), ALL).options[0]).toBe('suhu:panas');
  });
  it('mengganti pilihan dalam grup, tapi tambahan bisa banyak', () => {
    let o = defaultRacikan(latte, ALL).options;
    for (const key of ['susu:oat', 'tambahan:extra_shot', 'tambahan:cincau']) o = toggleOption(o, ALL.find((x) => x.key === key)!);
    expect(o).not.toContain('susu:fresh');
    expect(optionsPrice(o, ALL)).toBe(15000);
    expect(describeRacikan({ options: o, note: ' sedotan dipisah ' }, ALL)).toBe('Dingin · Susu Oat · Extra shot · Cincau · "sedotan dipisah"');
    expect(toggleOption(o, ALL.find((x) => x.key === 'tambahan:cincau')!)).not.toContain('tambahan:cincau');
  });
  it('racikan sama = satu baris keranjang, apa pun urutannya', () => {
    expect(lineKey(1, { options: ['a', 'b'], note: '' })).toBe(lineKey(1, { options: ['b', 'a'], note: ' ' }));
    expect(lineKey(1, { options: ['a'], note: '' })).not.toBe(lineKey(1, { options: ['b'], note: '' }));
  });
  it('pesan lagi mengulang racikan, tapi tidak mengganti pilihan yang habis', () => {
    const item = { id: 9, product_id: 1, product_name: 'Iced Latte', unit_price: 26000, quantity: 1, customization: { Catatan: 'x' }, options: ['suhu:dingin', 'susu:oat'] };
    expect(racikanFromOrder(item, [latte], ALL)?.racikan).toEqual({ options: ['suhu:dingin', 'susu:oat'], note: 'x' });
    expect(racikanFromOrder(item, [latte], ALL.filter((o) => o.key !== 'susu:oat'))).toBeNull();
    expect(racikanFromOrder({ ...item, options: [] }, [latte], ALL)?.racikan).toEqual(defaultRacikan(latte, ALL));
    expect(racikanFromOrder({ ...item, product_name: 'Lain' }, [latte], ALL)).toBeNull();
  });
});

describe('peringatan alergi', () => {
  const menu = { id: 1, name: 'Iced Latte', description: '', price: 1, image: '', allergens: 'Susu, kacang almond' };
  it('mengenali kata lain untuk alergen yang sama, dua bahasa', () => {
    expect(allergyMatches(menu, 'laktosa')).toEqual(['laktosa']);
    expect(allergyMatches(menu, 'Milk and nuts')).toEqual(['milk', 'nuts']);
    expect(allergyMatches(menu, 'telur, udang')).toEqual([]);
    expect(allergyMatches({ ...menu, allergens: undefined }, 'susu')).toEqual([]);
  });
});
