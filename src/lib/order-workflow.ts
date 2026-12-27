import { tableError } from '@/lib/cafe-map';

// Cermin dari public.order_transition_allowed di database.
// Server tetap satu-satunya penentu: ini hanya untuk menampilkan tombol yang relevan.

export type Fulfillment = 'dine_in' | 'takeaway' | 'delivery';
export type OrderStatus =
  | 'new'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'courier_pickup'
  | 'on_the_way'
  | 'delivered'
  | 'completed'
  | 'rejected'
  | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export const FULFILLMENT_LABEL: Record<Fulfillment, string> = {
  dine_in: 'Makan di tempat',
  takeaway: 'Bawa pulang',
  delivery: 'Antar',
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Belum bayar',
  paid: 'Lunas',
  refunded: 'Dikembalikan',
};

export function statusLabel(status: OrderStatus, fulfillment: Fulfillment): string {
  switch (status) {
    case 'new':
      return 'Menunggu konfirmasi';
    case 'confirmed':
      return 'Dikonfirmasi';
    case 'preparing':
      return 'Sedang dibuat';
    case 'ready':
      return fulfillment === 'dine_in' ? 'Siap disajikan' : fulfillment === 'delivery' ? 'Siap dikirim' : 'Siap diambil';
    case 'courier_pickup':
      return 'Diambil kurir';
    case 'on_the_way':
      return 'Dalam perjalanan';
    case 'delivered':
      return 'Sudah sampai';
    case 'completed':
      return 'Selesai';
    case 'rejected':
      return 'Ditolak';
    case 'cancelled':
      return 'Dibatalkan';
  }
}

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'rejected'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed'],
  courier_pickup: ['on_the_way'],
  on_the_way: ['delivered'],
  delivered: ['completed'],
  completed: [],
  rejected: [],
  cancelled: [],
};

export function allowedTransitions(fulfillment: Fulfillment, from: OrderStatus): OrderStatus[] {
  if (from === 'ready') return fulfillment === 'delivery' ? ['courier_pickup'] : ['completed'];
  if (['courier_pickup', 'on_the_way', 'delivered'].includes(from) && fulfillment !== 'delivery') return [];
  return NEXT[from];
}

export function canTransition(fulfillment: Fulfillment, from: OrderStatus, to: OrderStatus): boolean {
  return allowedTransitions(fulfillment, from).includes(to);
}

// Urutan langkah untuk timeline pelanggan.
export function stepsFor(fulfillment: Fulfillment): OrderStatus[] {
  if (fulfillment === 'delivery') {
    return ['new', 'confirmed', 'preparing', 'ready', 'courier_pickup', 'on_the_way', 'delivered', 'completed'];
  }
  return ['new', 'confirmed', 'preparing', 'ready', 'completed'];
}

export const isFinal = (status: OrderStatus) => ['completed', 'rejected', 'cancelled'].includes(status);
// Masih berjalan: belum selesai, dan bukan pesanan lama yang lupa ditutup kafe.
export const RECENT_MS = 12 * 60 * 60 * 1000;
export const isRunning = (o: { status: OrderStatus; created_at: string; pickup_at?: string | null }, now: number) =>
  !isFinal(o.status) && (now - new Date(o.created_at).getTime() < RECENT_MS || (!!o.pickup_at && new Date(o.pickup_at).getTime() > now));
export const needsReason = (to: OrderStatus) => to === 'rejected' || to === 'cancelled';

// Label tombol aksi admin.
export function actionLabel(to: OrderStatus, fulfillment: Fulfillment): string {
  switch (to) {
    case 'confirmed':
      return 'Konfirmasi';
    case 'rejected':
      return 'Tolak';
    case 'preparing':
      return 'Mulai buat';
    case 'ready':
      return fulfillment === 'dine_in' ? 'Siap disajikan' : fulfillment === 'delivery' ? 'Siap dikirim' : 'Siap diambil';
    case 'courier_pickup':
      return 'Diambil kurir';
    case 'on_the_way':
      return 'Dalam perjalanan';
    case 'delivered':
      return 'Sudah sampai';
    case 'completed':
      return fulfillment === 'dine_in' ? 'Sudah disajikan' : fulfillment === 'takeaway' ? 'Sudah diambil' : 'Selesaikan';
    case 'cancelled':
      return 'Batalkan';
    default:
      return to;
  }
}

// Kelompok dashboard admin.
export type Bucket =
  | 'new'
  | 'awaiting'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'delivery'
  | 'completed'
  | 'cancelled';

export const BUCKETS: { key: Bucket; label: string }[] = [
  { key: 'new', label: 'Pesanan baru' },
  { key: 'awaiting', label: 'Menunggu konfirmasi' },
  { key: 'confirmed', label: 'Dikonfirmasi' },
  { key: 'preparing', label: 'Sedang dibuat' },
  { key: 'ready', label: 'Siap' },
  { key: 'delivery', label: 'Pengantaran' },
  { key: 'completed', label: 'Selesai' },
  { key: 'cancelled', label: 'Batal / ditolak' },
];

export function bucketOf(order: { status: OrderStatus; acknowledged_at: string | null }): Bucket {
  switch (order.status) {
    case 'new':
      return order.acknowledged_at ? 'awaiting' : 'new';
    case 'confirmed':
      return 'confirmed';
    case 'preparing':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'courier_pickup':
    case 'on_the_way':
    case 'delivered':
      return 'delivery';
    case 'completed':
      return 'completed';
    default:
      return 'cancelled';
  }
}

// Pesanan baru yang dibiarkan lebih dari 5 menit butuh perhatian.
export const ATTENTION_AFTER_MS = 5 * 60 * 1000;
export function needsAttention(order: { status: OrderStatus; created_at: string }, now: number): boolean {
  return order.status === 'new' && now - new Date(order.created_at).getTime() > ATTENTION_AFTER_MS;
}

// Pesan error server -> bahasa pengguna.
export function orderErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';
  const table = tableError(raw);
  if (table) return table;
  if (raw.includes('stale_status')) return 'Status pesanan sudah diubah orang lain. Data dimuat ulang.';
  if (raw.includes('invalid_transition')) return 'Perubahan status ini tidak diizinkan.';
  if (raw.includes('forbidden')) return 'Kamu tidak punya izin untuk aksi ini.';
  if (raw.includes('reason_required')) return 'Tulis alasannya dulu.';
  if (raw.includes('address_required')) return 'Alamat antar wajib diisi (minimal 10 karakter).';
  if (raw.includes('product_unavailable')) return 'Ada menu di keranjang yang sudah tidak tersedia.';
  if (raw.includes('invalid_quantity') || raw.includes('invalid_items')) return 'Isi keranjang tidak valid.';
  if (raw.includes('cafe_closed')) return 'Kafe lagi tutup. Kamu bisa jadwalkan untuk diambil nanti.';
  if (raw.includes('schedule_closed')) return 'Kafe tutup di jam itu. Pilih jam lain, ya.';
  if (raw.includes('invalid_schedule')) return 'Jam ambil sudah lewat atau terlalu jauh. Pilih jam lain.';
  if (raw.includes('delivery_paused')) return 'Antar lagi dijeda. Coba ambil sendiri atau makan di tempat.';
  if (raw.includes('out_of_stock')) return `${raw.split('out_of_stock: ')[1] ?? 'Ada menu yang'} baru saja habis. Hapus dari keranjang dulu.`;
  if (raw.includes('voucher_min_total')) return 'Isi keranjangmu belum cocok dengan potongan ini.';
  if (/voucher_invalid|promo_/.test(raw)) return 'Voucher atau kode ini sudah tidak bisa dipakai. Pilih yang lain.';
  if (raw.includes('menu_offline')) return 'Menu belum tersambung ke kafe. Muat ulang aplikasinya, lalu coba lagi.';
  if (raw.includes('option_unavailable') || raw.includes('invalid_options')) return 'Ada pilihan racikan yang sedang habis. Hapus dari keranjang, lalu pilih yang lain.';
  if (raw.includes('price_changed')) return 'Promo hari ini sudah berganti. Cek lagi totalnya, lalu pesan ulang.';
  if (raw.includes('invalid_branch')) return 'Cabang sedang tutup.';
  if (raw.includes('cannot_cancel')) return 'Pesanan sudah diproses kedai, tidak bisa dibatalkan.';
  if (raw.includes('already_paid')) return 'Pesanan ini sudah lunas.';
  if (raw.includes('not_authenticated') || raw.includes('JWT')) return 'Sesi habis, silakan masuk lagi.';
  if (raw.includes('Failed to fetch') || raw.includes('Network request failed')) return 'Koneksi internet terputus.';
  return 'Gagal, coba lagi.';
}

// ---------- Estimasi waktu selesai ----------
// Dasar (rata-rata industri): latte/cappuccino 90–150 detik per minuman (dibulatkan 2 menit per item),
// target satu pesanan di kedai sekitar 4 menit, pengantaran ojek online sekitar 25–29 menit.
// shortcut: 1 "menit" dihitung 1 detik supaya alur mudah dites; ganti ETA_UNIT_MS ke 60_000 untuk produksi.
export const ETA_UNIT_MS = 1000;
export const ETA_IS_TEST_MODE = ETA_UNIT_MS < 60_000;

export const ETA_MINUTES = {
  confirm: 2,
  queue: 1,
  perItem: 2,
  courierPickup: 3,
  courierHandover: 2,
  travel: 25,
  serve: 1,
};

function stageMinutes(status: OrderStatus, fulfillment: Fulfillment, itemCount: number): number {
  switch (status) {
    case 'new':
      return ETA_MINUTES.confirm;
    case 'confirmed':
      return ETA_MINUTES.queue;
    case 'preparing':
      return Math.max(ETA_MINUTES.perItem, ETA_MINUTES.perItem * itemCount);
    case 'ready':
      return fulfillment === 'dine_in' ? ETA_MINUTES.serve : fulfillment === 'delivery' ? ETA_MINUTES.courierPickup : 0;
    case 'courier_pickup':
      return ETA_MINUTES.courierHandover;
    case 'on_the_way':
      return ETA_MINUTES.travel;
    default:
      return 0;
  }
}

export interface Estimate {
  remainingMs: number;
  finishAt: number;
  overdue: boolean;
}

// statusSince: kapan pesanan masuk ke status sekarang (dari riwayat status).
export function estimateFinish(
  order: { status: OrderStatus; fulfillment: Fulfillment },
  itemCount: number,
  statusSince: number,
  now: number
): Estimate | null {
  if (isFinal(order.status) || order.status === 'delivered') return null;
  const steps = stepsFor(order.fulfillment);
  const index = steps.indexOf(order.status);
  if (index < 0) return null;

  const current = stageMinutes(order.status, order.fulfillment, itemCount) * ETA_UNIT_MS;
  const elapsed = Math.max(0, now - statusSince);
  let rest = 0;
  for (const s of steps.slice(index + 1)) rest += stageMinutes(s, order.fulfillment, itemCount) * ETA_UNIT_MS;

  const remainingCurrent = Math.max(0, current - elapsed);
  const remainingMs = remainingCurrent + rest;
  return { remainingMs, finishAt: now + remainingMs, overdue: elapsed > current };
}
