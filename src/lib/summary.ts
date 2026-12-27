import { clockWib, startOfDay } from '@/lib/cafe-time';
import { isFinal } from '@/lib/order-workflow';
import type { Order } from '@/lib/orders-api';

export interface HourBar { hour: number; count: number; total: number }

const stopped = (o: Pick<Order, 'status'>) => o.status === 'rejected' || o.status === 'cancelled';

// Pesanan hari ini per jam WIB. Rentangnya melebar kalau ada pesanan di luar 08.00-21.00.
export function ordersByHour(orders: Pick<Order, 'status' | 'created_at' | 'total' | 'tip'>[], now: number): HourBar[] {
  const today = orders.filter((o) => !stopped(o) && new Date(o.created_at).getTime() >= startOfDay(now));
  const hourOf = (o: { created_at: string }) => Number(clockWib(o.created_at).slice(0, 2));
  const hours = today.map(hourOf);
  const from = Math.min(8, ...hours);
  const to = Math.max(21, ...hours);
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const mine = today.filter((o) => hourOf(o) === from + i);
    return { hour: from + i, count: mine.length, total: mine.reduce((n, o) => n + o.total - (o.tip ?? 0), 0) };
  });
}

export interface SoldMenu { name: string; qty: number; total: number }
export interface Sales { revenue: number; tips: number; average: number; completed: number; active: number; stopped: number; unpaid: number; menu: SoldMenu[] }

// Omzet = pendapatan kotor dari pesanan selesai. Untung bersih butuh data modal (HPP) yang belum ada.
export function salesSince(orders: Pick<Order, 'status' | 'payment_status' | 'created_at' | 'total' | 'tip' | 'items'>[], from: number): Sales {
  const mine = orders.filter((o) => new Date(o.created_at).getTime() >= from);
  const done = mine.filter((o) => o.status === 'completed');
  // Tip milik barista, bukan pendapatan kafe.
  const tips = done.reduce((n, o) => n + (o.tip ?? 0), 0);
  const revenue = done.reduce((n, o) => n + o.total, 0) - tips;
  const menu = new Map<string, SoldMenu>();
  for (const it of done.flatMap((o) => o.items ?? [])) {
    const sold = menu.get(it.product_name) ?? { name: it.product_name, qty: 0, total: 0 };
    sold.qty += it.quantity;
    sold.total += it.quantity * it.unit_price;
    menu.set(sold.name, sold);
  }
  return {
    revenue,
    tips,
    average: done.length ? Math.round(revenue / done.length) : 0,
    completed: done.length,
    active: mine.filter((o) => !isFinal(o.status)).length,
    stopped: mine.filter(stopped).length,
    unpaid: mine.filter((o) => o.payment_status === 'unpaid' && !stopped(o)).reduce((n, o) => n + o.total, 0),
    menu: [...menu.values()].sort((a, b) => b.qty - a.qty || b.total - a.total),
  };
}
