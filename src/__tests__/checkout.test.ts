import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/components/ui', () => ({}));

import { billOf, blockedReason, orderExtra } from '@/lib/checkout';
import { amountsByMember, splitBill } from '@/lib/group-api';

const method = { fulfillment: 'takeaway' as const, address: '', tableNo: '', pickupAt: null, tumbler: false, noStraw: false, tip: 0 };
const promo = { type: 'promo' as const, promo: { code: 'UJI', description: '', kind: 'amount' as const, value: 5000, max_discount: null, min_total: 30000, max_uses: null, expires_at: null, is_active: true } };

describe('tagihan (sama dengan place_order di server)', () => {
  it('tip ditambahkan setelah potongan', () => {
    expect(billOf(20000, 20000, { ...method, tip: 5000, tumbler: true }, null).total).toBe(23000);
    expect(billOf(57000, 21000, { ...method, tip: 2000 }, promo)).toMatchObject({ dealOff: 5000, dealLabel: 'Kode UJI', total: 54000 });
  });
  it('tumbler tidak berlaku untuk antar', () => {
    expect(billOf(20000, 20000, { ...method, fulfillment: 'delivery', tumbler: true }, null).total).toBe(20000);
  });
  it('hanya mengirim yang dipilih', () => {
    expect(orderExtra(method, null)).toEqual({});
    expect(orderExtra({ ...method, tip: 5000, noStraw: true, tableNo: '07' }, promo)).toEqual({ tip: 5000, no_straw: true, promo_code: 'UJI' });
  });
  it('menahan pesanan yang pasti ditolak server', () => {
    const ok = { isOnline: true, checkoutOpen: true, soldOut: false, hasBranch: true, status: null, method, dealTooSmall: false };
    expect(blockedReason(ok)).toBeNull();
    expect(blockedReason({ ...ok, isOnline: false })).toContain('offline');
    expect(blockedReason({ ...ok, method: { ...method, fulfillment: 'delivery', address: 'Jl. X' } })).toContain('alamat');
  });
});

describe('patungan', () => {
  it('jumlah bagian selalu sama dengan total', () => {
    const share = splitBill(50000, { ani: 20000, budi: 20000, cici: 15000 }, 'ani');
    expect(share).toEqual({ ani: 18183, budi: 18181, cici: 13636 });
    expect(Object.values(share).reduce((a, b) => a + b, 0)).toBe(50000);
  });
  it('yang belum pesan tidak ikut bayar, grup kosong tidak error', () => {
    expect(splitBill(26000, { ani: 0, budi: 20000 }, 'budi')).toEqual({ ani: 0, budi: 26000 });
    expect(splitBill(0, { ani: 0 }, 'ani')).toEqual({ ani: 0 });
  });
  it('menjumlahkan item per orang', () => {
    const item = { product_id: 1, name: 'Kopi', category: 'kopi' as const, options: [], note: null, available: true };
    const group = { members: [{ user_id: 'a', name: 'A' }, { user_id: 'b', name: 'B' }], items: [{ ...item, id: 1, user_id: 'a', quantity: 2, unit_price: 18000 }, { ...item, id: 2, user_id: 'a', quantity: 1, unit_price: 10000 }] };
    expect(amountsByMember(group)).toEqual({ a: 46000, b: 0 });
  });
});
