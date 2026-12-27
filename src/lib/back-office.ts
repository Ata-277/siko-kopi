import { formatRupiah } from '@/data/products';
import type { ClosedShift } from '@/lib/admin-api';
import type { PromoCode } from '@/lib/cafe-api';
import { clockWib, dayLabel, DayHours, isTime } from '@/lib/cafe-time';

// Hitungan untuk halaman-halaman di tab Lainnya.

// ---------- Shift kasir ----------
// Uang fisik dikurangi yang seharusnya: minus = kurang. null = shiftnya belum ditutup.
export const shiftGap = (s: Pick<ClosedShift, 'closed_at' | 'closing_cash' | 'expected_cash'>): number | null => (s.closed_at ? (s.closing_cash ?? 0) - (s.expected_cash ?? 0) : null);
export const gapText = (gap: number): string => (gap === 0 ? 'Kas pas' : `${gap < 0 ? 'Kurang' : 'Lebih'} ${formatRupiah(Math.abs(gap))}`);

export function elapsed(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} jam`, (m || !h) && `${m} menit`].filter(Boolean).join(' ');
}

// ---------- Kode promo ----------
export const promoState = (p: Pick<PromoCode, 'is_active' | 'expires_at'>, now: number): 'on' | 'off' | 'expired' =>
  p.expires_at && new Date(p.expires_at).getTime() < now ? 'expired' : p.is_active ? 'on' : 'off';

// Seluruh syaratnya dalam kalimat biasa, supaya salah ketik angka langsung kelihatan sebelum disimpan.
export function promoSentence(p: Pick<PromoCode, 'kind' | 'value' | 'max_discount' | 'min_total' | 'max_uses' | 'expires_at'>, now: number): string {
  const worth = p.kind === 'amount' ? formatRupiah(p.value) : `${p.value}%${p.max_discount ? `, paling banyak ${formatRupiah(p.max_discount)},` : ' tanpa batas rupiah'}`;
  const until = p.expires_at ? new Date(p.expires_at).getTime() : null;
  return [
    `Potongan ${worth} untuk belanja ${p.min_total ? `minimal ${formatRupiah(p.min_total)}` : 'berapa pun'}.`,
    `Sekali per akun${p.max_uses ? `, habis setelah dipakai ${p.max_uses} kali` : ''}.`,
    until === null ? 'Berlaku sampai kamu matikan.' : `${until < now ? 'Berakhir' : 'Berlaku sampai'} ${dayLabel(until, now).replace(/^(Hari ini|Besok)$/, (d) => d.toLowerCase())} jam ${clockWib(until)}.`,
  ].join(' ');
}

// ---------- Jam buka ----------
// Jam diketik angkanya saja: 830 -> 08:30.
export function typeTime(text: string): string {
  const typed = text.replace(/\D/g, '');
  const digits = (Number(typed[0]) > 2 ? `0${typed}` : typed).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

// Sumbunya mulai jam 4 pagi, supaya kafe yang tutup lewat tengah malam tetap satu garis.
export const DAY_STARTS = 4;
// Bagian hari yang lampunya menyala, dari 0 sampai 1.
export function litParts(h: DayHours): [number, number][] {
  if (!h || !isTime(h.open) || !isTime(h.close)) return [];
  const at = (t: string) => ((Number(t.slice(0, 2)) + Number(t.slice(3)) / 60 - DAY_STARTS + 24) % 24) / 24;
  const [open, close] = [at(h.open), at(h.close)];
  if (open === close) return [[0, 1]];
  if (close > open) return [[open, close]];
  return close === 0 ? [[open, 1]] : [[0, close], [open, 1]];
}

// ---------- Acara ----------
// Kotak-kotak satu bulan, mulai Minggu. null = kotak kosong sebelum tanggal 1.
export function monthGrid(year: number, month: number): (number | null)[] {
  const blanks = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

// ---------- Ulasan ----------
// Jumlah ulasan per bintang: isi ke-0 = bintang 1.
export const ratingCounts = (list: { rating: number }[]): number[] => [1, 2, 3, 4, 5].map((n) => list.filter((r) => r.rating === n).length);
export const ratingAverage = (list: { rating: number }[]): string => (list.reduce((n, r) => n + r.rating, 0) / Math.max(1, list.length)).toFixed(1).replace('.', ',');
