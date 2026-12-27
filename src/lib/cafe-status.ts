import type { CafeStatus } from '@/lib/cafe-api';
import { clockWib, dayLabel } from '@/lib/cafe-time';

export type Crowd = 'Sepi' | 'Sedang' | 'Ramai';

export interface StatusView {
  open: boolean;
  title: string;
  detail: string;
  crowd: Crowd | null;
  // Perkiraan pesanan jadi kalau dipesan sekarang; 0 saat tutup.
  minutes: number;
}

const LAST_ORDER_MIN = 45;

export function describeStatus(s: CafeStatus, now: number): StatusView {
  if (s.is_paused) return { open: false, title: 'Tutup sementara', detail: 'Belum bisa menerima pesanan dulu, ya.', crowd: null, minutes: 0 };
  if (!s.is_open || !s.closes_at) {
    const next = s.opens_at ? new Date(s.opens_at).getTime() : null;
    return {
      open: false,
      title: 'Lagi tutup',
      detail: next ? `Buka ${dayLabel(next, now).toLowerCase()} jam ${clockWib(next)}. Kamu bisa pesan untuk diambil nanti.` : 'Jam buka berikutnya belum diatur.',
      crowd: null,
      minutes: 0,
    };
  }
  const left = Math.round((new Date(s.closes_at).getTime() - now) / 60_000);
  const crowd: Crowd = s.active_orders <= 2 ? 'Sepi' : s.active_orders <= 7 ? 'Sedang' : 'Ramai';
  // shortcut: 5 menit + 2 menit per pesanan di antrean; ganti dengan rata-rata asli kalau datanya sudah cukup.
  const minutes = 5 + 2 * s.active_orders;
  return {
    open: true,
    title: left <= LAST_ORDER_MIN ? `Tutup ${left} menit lagi` : left >= 23 * 60 ? 'Buka 24 jam' : `Buka sampai ${clockWib(s.closes_at)}`,
    detail: `Pesan sekarang jadi ±${minutes} menit`,
    crowd,
    minutes,
  };
}
