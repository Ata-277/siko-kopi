import { dateTimeWib } from '@/lib/cafe-time';
import type { Order } from '@/lib/orders-api';

// Hal yang harus dilihat barista sebelum mulai membuat pesanan.
export const specialNotes = (o: Pick<Order, 'table_no' | 'pickup_at' | 'tumbler' | 'no_straw'>): string =>
  [o.table_no && `Meja ${o.table_no}`, o.pickup_at && `Diambil ${dateTimeWib(o.pickup_at)}`, o.tumbler && 'Pakai tumbler pelanggan', o.no_straw && 'Tanpa sedotan']
    .filter(Boolean)
    .join(' · ');
