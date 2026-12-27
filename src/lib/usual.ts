import type { Order, OrderItem } from '@/lib/orders-api';

// Menu yang paling sering dipesan akun ini, masing-masing dengan pesanan terakhirnya.
// orders harus urut dari yang terbaru.
export function usualItems(orders: Order[]): OrderItem[] {
  const seen = new Map<number, { item: OrderItem; count: number }>();
  for (const o of orders) {
    if (o.status === 'rejected' || o.status === 'cancelled') continue;
    for (const item of o.items ?? []) {
      if (!item.product_id) continue;
      const known = seen.get(item.product_id);
      if (known) known.count += item.quantity;
      else seen.set(item.product_id, { item, count: item.quantity });
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count).slice(0, 6).map((x) => x.item);
}
