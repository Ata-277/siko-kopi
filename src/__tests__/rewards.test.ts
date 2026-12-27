import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { bestVoucher, cardOf, checkInDays, discountOf, freshStamps, shelfPosition, tierOf, Voucher } from '@/lib/rewards';

const v = (patch: Partial<Voucher>): Voucher => ({
  id: 'x', title: 'V', kind: 'amount', value: 10000, max_discount: null, min_total: 0, expires_at: '2099-01-01T00:00:00Z', used_at: null, gift_code: null, ...patch,
});

const cup = (id: number, price: number, base = price) => ({ id, price, base });

describe('voucher', () => {
  it('rumusnya sama dengan discount_amount di server', () => {
    expect(discountOf(v({}), 8000, [])).toBe(8000);
    expect(discountOf(v({ kind: 'percent', value: 20, max_discount: 10000 }), 57000, [])).toBe(10000);
    expect(discountOf(v({ kind: 'percent', value: 20 }), 40000, [])).toBe(8000);
    expect(discountOf(v({ kind: 'free_drink', max_discount: 35000 }), 36000, [cup(9, 21000)])).toBe(21000);
    expect(discountOf(v({ min_total: 30000 }), 29999, [])).toBe(0);
  });
  it('hadiah stempel hanya untuk menu pilihan, tambahan tetap dibayar', () => {
    const reward = v({ kind: 'free_drink', max_discount: 35000, product_ids: [8, 12, 5, 1] });
    expect(discountOf(reward, 25000, [cup(7, 25000)])).toBe(0);
    expect(discountOf(reward, 53000, [cup(7, 25000), cup(1, 28000, 18000)])).toBe(18000);
    expect(discountOf(reward, 35000, [cup(8, 12000), cup(5, 23000, 17000)])).toBe(17000);
  });
  it('memilih yang paling hemat dan masih berlaku', () => {
    const list = [
      v({ id: 'kecil', value: 5000 }), v({ id: 'besar', value: 15000 }), v({ id: 'terpakai', value: 99000, used_at: '2026-01-01' }),
      v({ id: 'dikado', value: 99000, gift_code: 'KADO1' }), v({ id: 'basi', value: 99000, expires_at: '2020-01-01T00:00:00Z' }),
    ];
    expect(bestVoucher(list, 50000, [])?.id).toBe('besar');
    expect(bestVoucher([], 50000, [])).toBeNull();
  });
  it('tier di batas gelas', () => {
    expect([0, 19, 20, 49, 50].map((c) => tierOf(c).name)).toEqual(['Member', 'Member', 'Silver', 'Silver', 'Gold']);
    expect(tierOf(50).next).toBeNull();
  });
});

describe('kartu stempel dan check-in', () => {
  it('gelas ke-10 tampil sebagai kartu penuh, bukan kartu kosong', () => {
    expect([0, 1, 9, 10, 11, 20].map((c) => cardOf(c).stamps)).toEqual([0, 1, 9, 10, 1, 10]);
    expect([0, 9, 10, 11].map((c) => cardOf(c).full)).toEqual([false, false, true, false]);
    expect(cardOf(10).no).toBe(cardOf(1).no);
    expect(cardOf(11).no).not.toBe(cardOf(10).no);
  });
  it('hanya stempel baru di kartu ini yang dicap ulang', () => {
    expect(freshStamps(7, 5)).toBe(2);
    expect(freshStamps(7, 7)).toBe(0);
    expect(freshStamps(12, 8)).toBe(2);
    expect(freshStamps(3, 9)).toBe(0);
  });
  it('hari ke-7 tetap penuh sampai besok', () => {
    expect(checkInDays({ streak: 0, checked_in: false })).toBe(0);
    expect(checkInDays({ streak: 6, checked_in: false })).toBe(6);
    expect(checkInDays({ streak: 7, checked_in: true })).toBe(7);
    expect(checkInDays({ streak: 7, checked_in: false })).toBe(0);
    expect(checkInDays({ streak: 8, checked_in: true })).toBe(1);
  });
  it('rak gelas: tiap level tepat di gelasnya', () => {
    expect(shelfPosition(0)).toBeCloseTo(1 / 6);
    expect(shelfPosition(10)).toBeCloseTo(1 / 3);
    expect(shelfPosition(20)).toBeCloseTo(1 / 2);
    expect(shelfPosition(50)).toBe(1);
  });
});
