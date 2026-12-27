import { formatRupiah } from '@/data/products';
import { actionLabel, allowedTransitions, isRunning, needsReason, OrderStatus } from '@/lib/order-workflow';
import type { Order, OrderItem } from '@/lib/orders-api';

export type BarGroup = 'new' | 'queue' | 'making' | 'ready' | 'delivery' | 'scheduled';
const LABEL: Record<BarGroup, string> = {
  new: 'Menunggu konfirmasi', queue: 'Antre', making: 'Lagi diracik', ready: 'Siap', delivery: 'Diantar', scheduled: 'Terjadwal',
};
// Nama pendek di meja bar.
export const STATION: Record<BarGroup, string> = { new: 'Baru', queue: 'Antre', making: 'Diracik', ready: 'Siap', delivery: 'Diantar', scheduled: 'Nanti' };
const ORDER: BarGroup[] = ['new', 'queue', 'making', 'ready', 'delivery', 'scheduled'];
// Pesanan terjadwal baru masuk antrean 30 menit sebelum diambil.
const SOON_MS = 30 * 60_000;

type BarOrder = Pick<Order, 'status' | 'created_at' | 'pickup_at'>;

export function barGroupOf(o: BarOrder, now: number): BarGroup | null {
  if (!isRunning(o, now)) return null;
  switch (o.status) {
    case 'new': return 'new';
    case 'confirmed': return o.pickup_at && new Date(o.pickup_at).getTime() - now > SOON_MS ? 'scheduled' : 'queue';
    case 'preparing': return 'making';
    case 'ready': return 'ready';
    default: return 'delivery';
  }
}

const dueAt = (o: BarOrder) => new Date(o.pickup_at ?? o.created_at).getTime();

export function barQueue<T extends BarOrder>(orders: T[], now: number): { key: BarGroup; label: string; orders: T[] }[] {
  return ORDER.map((key) => ({ key, label: LABEL[key], orders: orders.filter((o) => barGroupOf(o, now) === key).sort((a, b) => dueAt(a) - dueAt(b)) })).filter((g) => g.orders.length > 0);
}

export const nextStep = (o: Pick<Order, 'fulfillment' | 'status'>): OrderStatus | null =>
  allowedTransitions(o.fulfillment, o.status).find((s) => !needsReason(s)) ?? null;

export function nextLabel(o: Pick<Order, 'fulfillment' | 'payment_status' | 'total'>, to: OrderStatus): string {
  if (to === 'confirmed') return 'Terima pesanan';
  if (to === 'preparing') return 'Mulai racik';
  if (to === 'completed') return o.payment_status === 'unpaid' ? `Selesai, terima ${formatRupiah(o.total)}` : 'Selesai';
  return actionLabel(to, o.fulfillment);
}

// "Gula 50%" dan "Susu Oat" perlu nama grupnya; "Es sedikit" sudah jelas sendiri.
export const modifiersOf = (it: Pick<OrderItem, 'customization'>): string[] =>
  Object.entries(it.customization ?? {})
    .filter(([group]) => group !== 'Catatan')
    .map(([group, value]) => (group === 'Suhu' || group === 'Tambahan' ? value : `${group} ${value}`));

export const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));

export type Places = Record<number, BarGroup>;
export const placesOf = (groups: { key: BarGroup; orders: { id: number }[] }[]): Places =>
  Object.fromEntries(groups.flatMap((g) => g.orders.map((o) => [o.id, g.key])));

// Pesanan yang berpindah di antara dua pembacaan. from null = baru masuk, to null = sudah keluar dari bar.
export interface BarMove { id: string; from: BarGroup | null; to: BarGroup | null }
export function barMoves(before: Places, after: Places): BarMove[] {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])].map(Number);
  return ids
    .filter((id) => before[id] !== after[id])
    .map((id) => ({ id: `${id}-${before[id] ?? ''}-${after[id] ?? ''}`, from: before[id] ?? null, to: after[id] ?? null }));
}
