import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { auditChanges, auditGroup, auditTitle } from '@/lib/audit';
import { barGroupOf, barMoves, barQueue, modifiersOf, nextLabel, nextStep } from '@/lib/bar-queue';
import { ordersByHour, salesSince } from '@/lib/summary';

const now = Date.parse('2026-12-24T12:00:00Z');
const at = (min: number) => new Date(now + min * 60_000).toISOString();

describe('antrean bar', () => {
  it('pesanan terjadwal menunggu sampai 30 menit sebelum diambil', () => {
    expect(barGroupOf({ status: 'confirmed', created_at: at(-5) }, now)).toBe('queue');
    expect(barGroupOf({ status: 'confirmed', created_at: at(-5), pickup_at: at(120) }, now)).toBe('scheduled');
    expect(barGroupOf({ status: 'confirmed', created_at: at(-5), pickup_at: at(20) }, now)).toBe('queue');
    expect(barGroupOf({ status: 'new', created_at: at(-60 * 48) }, now)).toBeNull();
  });
  it('urut dari yang paling lama, grup kosong tidak tampil', () => {
    const q = barQueue([{ id: 1, status: 'new' as const, created_at: at(-2) }, { id: 2, status: 'new' as const, created_at: at(-9) }, { id: 3, status: 'completed' as const, created_at: at(-9) }], now);
    expect(q.map((g) => [g.key, g.orders.map((o) => o.id)])).toEqual([['new', [2, 1]]]);
  });
  it('tombol berikutnya tidak pernah menolak pesanan', () => {
    expect(nextStep({ fulfillment: 'takeaway', status: 'new' })).toBe('confirmed');
    expect(nextStep({ fulfillment: 'delivery', status: 'ready' })).toBe('courier_pickup');
    expect(nextStep({ fulfillment: 'takeaway', status: 'completed' })).toBeNull();
    expect(nextLabel({ fulfillment: 'takeaway', payment_status: 'unpaid', total: 23000 }, 'completed')).toBe('Selesai, terima Rp23.000');
  });
  it('racikan terbaca jelas, catatan dipisah', () => {
    expect(modifiersOf({ customization: { Suhu: 'Es sedikit', Gula: '50%', Susu: 'Oat', Catatan: 'tanpa tutup' } })).toEqual(['Es sedikit', 'Gula 50%', 'Susu Oat']);
  });
});

describe('gelas di meja bar', () => {
  it('mencatat yang baru, yang pindah, dan yang keluar', () => {
    expect(barMoves({ 1: 'new', 2: 'making', 3: 'ready' }, { 1: 'queue', 2: 'making', 4: 'new' })).toEqual([
      { id: '1-new-queue', from: 'new', to: 'queue' },
      { id: '3-ready-', from: 'ready', to: null },
      { id: '4--new', from: null, to: 'new' },
    ]);
    expect(barMoves({ 1: 'new' }, { 1: 'new' })).toEqual([]);
  });
});

describe('audit log', () => {
  it('menampilkan nilai sebelum dan sesudah', () => {
    expect(auditTitle({ action: 'menu_changed' })).toBe('Mengubah menu');
    expect(auditChanges({ action: 'menu_changed', before: { price: 20000, is_available: true, image: 'a' }, after: { price: 22000, is_available: false, image: 'b' } })).toEqual([
      { label: 'Harga', from: 'Rp20.000', to: 'Rp22.000' },
      { label: 'Tersedia', from: 'ya', to: 'tidak' },
      { label: 'Foto' },
    ]);
    expect(auditChanges({ action: 'shift_closed', before: { expected_cash: 220000 }, after: { closing_cash: 215000 } })).toEqual([{ label: 'Seharusnya', to: 'Rp220.000' }, { label: 'Uang fisik', to: 'Rp215.000' }]);
    expect(auditChanges({ action: 'menu_deleted', before: { price: 20000, image: 'a' }, after: null })).toEqual([{ label: 'Harga', from: 'Rp20.000' }]);
    expect(['racikan_changed', 'voucher_given', 'order_rejected', 'shift_closed', 'kafe_changed'].map(auditGroup)).toEqual(['menu', 'promo', 'pesanan', 'staff', 'kafe']);
  });
});

describe('pesanan per jam', () => {
  const o = (created_at: string, status: 'completed' | 'cancelled' = 'completed') => ({ created_at, status, total: 20000, tip: 2000 });
  // 24 Des 2026 12:00 UTC = 19.00 WIB
  it('memakai jam WIB dan hanya hari ini', () => {
    const bars = ordersByHour([o('2026-12-24T03:10:00Z'), o('2026-12-24T03:50:00Z'), o('2026-12-23T16:59:00Z'), o('2026-12-24T03:20:00Z', 'cancelled')], now);
    expect(bars[0].hour).toBe(8);
    expect(bars.find((b) => b.hour === 10)).toEqual({ hour: 10, count: 2, total: 36000 });
    expect(bars.reduce((n, b) => n + b.count, 0)).toBe(2);
  });
  it('melebar untuk pesanan di luar jam biasa', () => {
    expect(ordersByHour([o('2026-12-23T17:30:00Z')], now)[0]).toEqual({ hour: 0, count: 1, total: 18000 });
  });
});

describe('ringkasan penjualan', () => {
  const item = (product_name: string, quantity: number, unit_price: number) => ({ product_name, quantity, unit_price }) as never;
  const o = (over: object) => ({ status: 'completed' as const, payment_status: 'paid' as const, created_at: at(-60), total: 0, tip: 0, items: [], ...over });
  const orders = [
    o({ total: 45000, tip: 5000, items: [item('Kopi Susu', 2, 20000)] }),
    o({ total: 25000, items: [item('Croissant', 1, 25000)] }),
    o({ status: 'preparing', payment_status: 'unpaid', total: 30000, items: [item('Croissant', 9, 1)] }),
    o({ status: 'cancelled', payment_status: 'unpaid', total: 99000 }),
    o({ total: 70000, created_at: at(-60 * 48), items: [item('Croissant', 3, 23000)] }),
  ];
  it('omzet hanya dari pesanan selesai, tanpa tip', () => {
    expect(salesSince(orders, now - 24 * 3600_000)).toEqual({
      revenue: 65000, tips: 5000, average: 32500, completed: 2, active: 1, stopped: 1, unpaid: 30000,
      menu: [{ name: 'Kopi Susu', qty: 2, total: 40000 }, { name: 'Croissant', qty: 1, total: 25000 }],
    });
  });
  it('rentang lebih panjang mengurutkan ulang menu', () => {
    expect(salesSince(orders, now - 7 * 24 * 3600_000).menu[0]).toEqual({ name: 'Croissant', qty: 4, total: 94000 });
  });
});
