import { describe, expect, it } from '@jest/globals';
import { allowedTransitions, bucketOf, canTransition, needsAttention, orderErrorMessage, stepsFor, isRunning } from '@/lib/order-workflow';

describe('alur status pesanan (cermin aturan database)', () => {
  it('pesanan baru hanya bisa dikonfirmasi atau ditolak', () => {
    expect(allowedTransitions('takeaway', 'new')).toEqual(['confirmed', 'rejected']);
    expect(canTransition('takeaway', 'new', 'ready')).toBe(false);
  });

  it('dine-in dan takeaway selesai langsung dari siap', () => {
    expect(allowedTransitions('dine_in', 'ready')).toEqual(['completed']);
    expect(allowedTransitions('takeaway', 'ready')).toEqual(['completed']);
  });

  it('delivery harus lewat kurir sebelum selesai', () => {
    expect(allowedTransitions('delivery', 'ready')).toEqual(['courier_pickup']);
    expect(canTransition('delivery', 'ready', 'completed')).toBe(false);
    expect(canTransition('delivery', 'on_the_way', 'delivered')).toBe(true);
    expect(canTransition('dine_in', 'on_the_way', 'delivered')).toBe(false);
  });

  it('status akhir tidak bisa diubah lagi', () => {
    expect(allowedTransitions('takeaway', 'completed')).toEqual([]);
    expect(allowedTransitions('takeaway', 'rejected')).toEqual([]);
    expect(allowedTransitions('delivery', 'cancelled')).toEqual([]);
  });

  it('timeline delivery lebih panjang dari takeaway', () => {
    expect(stepsFor('takeaway')).toHaveLength(5);
    expect(stepsFor('delivery')).toContain('on_the_way');
  });

  it('kelompok dashboard', () => {
    expect(bucketOf({ status: 'new', acknowledged_at: null })).toBe('new');
    expect(bucketOf({ status: 'new', acknowledged_at: '2026-12-21T00:00:00Z' })).toBe('awaiting');
    expect(bucketOf({ status: 'on_the_way', acknowledged_at: null })).toBe('delivery');
    expect(bucketOf({ status: 'rejected', acknowledged_at: null })).toBe('cancelled');
  });

  it('pesanan baru lebih dari 5 menit butuh perhatian', () => {
    const created = '2026-12-21T00:00:00Z';
    const t = new Date(created).getTime();
    expect(needsAttention({ status: 'new', created_at: created }, t + 6 * 60 * 1000)).toBe(true);
    expect(needsAttention({ status: 'new', created_at: created }, t + 60 * 1000)).toBe(false);
    expect(needsAttention({ status: 'confirmed', created_at: created }, t + 60 * 60 * 1000)).toBe(false);
  });

  it('error server diterjemahkan', () => {
    expect(orderErrorMessage({ message: 'stale_status: status sudah berubah' })).toMatch(/diubah orang lain/);
    expect(orderErrorMessage(new Error('forbidden: khusus admin'))).toMatch(/izin/);
  });
});

import { ETA_MINUTES, ETA_UNIT_MS, estimateFinish } from '@/lib/order-workflow';

describe('estimasi waktu selesai', () => {
  const u = ETA_UNIT_MS;

  it('takeaway 1 item baru masuk: konfirmasi + antre + buat', () => {
    const e = estimateFinish({ status: 'new', fulfillment: 'takeaway' }, 1, 0, 0);
    expect(e?.remainingMs).toBe((ETA_MINUTES.confirm + ETA_MINUTES.queue + ETA_MINUTES.perItem) * u);
  });

  it('delivery lebih lama karena perjalanan kurir', () => {
    const take = estimateFinish({ status: 'preparing', fulfillment: 'takeaway' }, 2, 0, 0)!;
    const del = estimateFinish({ status: 'preparing', fulfillment: 'delivery' }, 2, 0, 0)!;
    expect(del.remainingMs - take.remainingMs).toBe((ETA_MINUTES.courierPickup + ETA_MINUTES.courierHandover + ETA_MINUTES.travel) * u);
  });

  it('berkurang seiring waktu dan tidak pernah negatif', () => {
    const start = estimateFinish({ status: 'on_the_way', fulfillment: 'delivery' }, 1, 0, 0)!;
    const later = estimateFinish({ status: 'on_the_way', fulfillment: 'delivery' }, 1, 0, 10 * u)!;
    expect(start.remainingMs - later.remainingMs).toBe(10 * u);
    const late = estimateFinish({ status: 'on_the_way', fulfillment: 'delivery' }, 1, 0, 999 * u)!;
    expect(late.remainingMs).toBe(0);
    expect(late.overdue).toBe(true);
  });

  it('tidak ada estimasi untuk pesanan yang sudah selesai atau batal', () => {
    expect(estimateFinish({ status: 'completed', fulfillment: 'takeaway' }, 1, 0, 0)).toBeNull();
    expect(estimateFinish({ status: 'rejected', fulfillment: 'takeaway' }, 1, 0, 0)).toBeNull();
  });
});

describe('pesanan yang masih berjalan', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
  it('pesanan lama yang lupa ditutup tidak dihitung, kecuali terjadwal', () => {
    expect(isRunning({ status: 'preparing', created_at: at(-1) }, now)).toBe(true);
    expect(isRunning({ status: 'completed', created_at: at(-1) }, now)).toBe(false);
    expect(isRunning({ status: 'new', created_at: at(-48) }, now)).toBe(false);
    expect(isRunning({ status: 'new', created_at: at(-48), pickup_at: at(5) }, now)).toBe(true);
  });
});
