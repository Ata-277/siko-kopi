import { describe, expect, it } from '@jest/globals';
import { getOrderStage } from '@/lib/order-stage';

const order = { status: 'active' as const, createdAt: 0, brewAt: 20_000, readyAt: 45_000 };

describe('tahap pesanan (bab 14: state dari event waktu)', () => {
  it('dimulai dari diterima dengan hitung mundur ke tahap seduh', () => {
    const info = getOrderStage(order, 5_000);
    expect(info.stage).toBe('received');
    expect(info.secondsToNext).toBe(15);
  });

  it('berpindah ke diseduh lalu siap', () => {
    expect(getOrderStage(order, 20_000).stage).toBe('brewing');
    expect(getOrderStage(order, 44_100).secondsToNext).toBe(1);
    const ready = getOrderStage(order, 60_000);
    expect(ready.stage).toBe('ready');
    expect(ready.progress).toBe(1);
  });

  it('pesanan batal tidak pernah maju tahapnya', () => {
    expect(getOrderStage({ ...order, status: 'cancelled' }, 60_000).stage).toBe('cancelled');
  });
});
