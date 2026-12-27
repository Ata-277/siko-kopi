import { describe, expect, it } from '@jest/globals';

import type { Order } from '@/lib/orders-api';
import { usualItems } from '@/lib/usual';

const order = (status: string, ...items: [number, number, string[]?][]) =>
  ({ status, items: items.map(([product_id, quantity, options = []]) => ({ product_id, quantity, options })) }) as unknown as Order;

describe('usualItems', () => {
  it('yang paling sering di depan, dengan racikan dari pesanan terbaru', () => {
    const list = usualItems([
      order('completed', [1, 1, ['gula:50']]),
      order('completed', [2, 5]),
      order('completed', [1, 5, ['gula:normal']]),
    ]);
    expect(list.map((i) => [i.product_id, i.options])).toEqual([[1, ['gula:50']], [2, []]]);
  });
  it('pesanan yang ditolak atau dibatalkan tidak dihitung', () => {
    expect(usualItems([order('cancelled', [1, 9]), order('rejected', [2, 9])])).toEqual([]);
  });
});
