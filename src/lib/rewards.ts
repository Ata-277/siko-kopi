import type { Category } from '@/data/products';
import type { PromoCode } from '@/lib/cafe-api';
import { supabase } from '@/lib/supabase';

export interface Voucher {
  id: string;
  title: string;
  kind: 'amount' | 'percent' | 'free_drink';
  value: number;
  max_discount: number | null;
  min_total: number;
  expires_at: string;
  used_at: string | null;
  gift_code: string | null;
  // Hanya gratis untuk menu ini. Kosong = minuman apa saja.
  product_ids?: number[] | null;
}

// Minuman di keranjang. base = harga tanpa ukuran dan tambahan.
export interface Drink { id: number; price: number; base: number }
export const isDrink = (category?: Category) => category !== 'makanan' && category !== 'merch';

export interface Loyalty { cups: number; referral_code: string; was_referred: boolean; week_orders: number }

// birthday 'MM-DD'. my_daily juga menerbitkan voucher ulang tahun kalau harinya tiba.
export interface Daily { birthday: string | null; checked_in: boolean; streak: number }

export const CHECKIN_DAYS = 7;
export const STAMPS = 10;
export const MISSION_TARGET = 3;
export const TUMBLER_DISCOUNT = 2000;

export const TIERS = [
  { name: 'Member', from: 0, perk: 'Kumpulkan stempel tiap gelas' },
  { name: 'Silver', from: 20, perk: 'Bonus voucher Rp10.000' },
  { name: 'Gold', from: 50, perk: 'Bonus voucher Rp25.000' },
] as const;

export function tierOf(cups: number) {
  const index = TIERS.reduce((best, t, i) => (cups >= t.from ? i : best), 0);
  return { ...TIERS[index], next: TIERS[index + 1] ?? null };
}

// Gelas ke-10 mengisi kotak hadiah. Kartunya tetap tampil penuh sampai gelas berikutnya memulai kartu baru.
export function cardOf(cups: number) {
  const full = cups > 0 && cups % STAMPS === 0;
  return { full, stamps: full ? STAMPS : cups % STAMPS, no: Math.floor((cups - 1) / STAMPS) };
}
// Berapa stempel di kartu ini yang belum pernah dilihat pelanggan.
export const freshStamps = (cups: number, seen: number) => Math.min(Math.max(cups - seen, 0), cardOf(cups).stamps);

// Hari yang sudah terisi dari 7. Hari ke-7 yang baru dicapai tetap penuh sampai besok.
export function checkInDays(daily: Pick<Daily, 'streak' | 'checked_in'>): number {
  const days = daily.streak % CHECKIN_DAYS;
  return days === 0 && daily.streak > 0 && daily.checked_in ? CHECKIN_DAYS : days;
}

// Letak di rak gelas, 0 sampai 1. Tiap level berdiri di tengah sepertiga bagiannya.
export function shelfPosition(cups: number): number {
  const tier = tierOf(cups);
  if (!tier.next) return 1;
  const index = TIERS.findIndex((t) => t.name === tier.name);
  return (index + 0.5 + (cups - tier.from) / (tier.next.from - tier.from)) / TIERS.length;
}

// Pratinjau saja. Potongan sebenarnya dihitung server (fungsi discount_amount) dengan rumus yang sama.
export function discountOf(
  d: Pick<Voucher, 'kind' | 'value' | 'max_discount' | 'min_total' | 'product_ids'> | Pick<PromoCode, 'kind' | 'value' | 'max_discount' | 'min_total'>,
  subtotal: number,
  drinks: Drink[],
): number {
  if (subtotal < d.min_total) return 0;
  if (d.kind === 'amount') return Math.min(d.value, subtotal);
  if (d.kind === 'percent') return Math.min(Math.round((subtotal * d.value) / 100), d.max_discount ?? subtotal);
  const picks = 'product_ids' in d ? d.product_ids : null;
  const best = Math.max(0, ...drinks.map((i) => (!picks ? i.price : picks.includes(i.id) ? i.base : 0)));
  return Math.min(best, d.max_discount ?? best);
}

export const isUsable = (v: Voucher, now = Date.now()) => !v.used_at && !v.gift_code && new Date(v.expires_at).getTime() > now;

// Voucher dengan potongan terbesar; kalau sama, yang paling cepat kedaluwarsa.
export function bestVoucher(vouchers: Voucher[], subtotal: number, drinks: Drink[], now = Date.now()): Voucher | null {
  const ranked = vouchers
    .filter((v) => isUsable(v, now))
    .map((v) => ({ v, off: discountOf(v, subtotal, drinks) }))
    .filter((x) => x.off > 0)
    .sort((a, b) => b.off - a.off || a.v.expires_at.localeCompare(b.v.expires_at));
  return ranked[0]?.v ?? null;
}

// null = gagal dimuat, supaya tidak terbaca sebagai dompet kosong.
export async function fetchVouchers(): Promise<Voucher[] | null> {
  const { data, error } = await supabase
    .from('vouchers')
    .select('*')
    .order('expires_at');
  return error || !data ? null : (data as Voucher[]);
}
export async function fetchLoyalty(): Promise<Loyalty | null> {
  const { data, error } = await supabase.rpc('my_loyalty');
  if (error) throw new Error(error.message);
  return (data as Loyalty[])[0] ?? null;
}
// null = belum masuk, offline, atau migrasi patungan belum dijalankan: kartunya tidak ditampilkan.
export async function fetchDaily(): Promise<Daily | null> {
  const { data, error } = await supabase.rpc('my_daily');
  return error ? null : ((data as Daily[])[0] ?? null);
}
export async function dailyCheckIn(): Promise<number> {
  const { data, error } = await supabase.rpc('daily_check_in');
  if (error) throw new Error(error.message);
  return data as number;
}
export async function setBirthday(month: number, day: number): Promise<void> {
  const { error } = await supabase.rpc('set_birthday', { p_month: month, p_day: day });
  if (error) throw new Error(error.message);
}
export async function checkPromoCode(code: string): Promise<PromoCode> {
  const { data, error } = await supabase.rpc('check_promo_code', { p_code: code });
  if (error) throw new Error(error.message);
  return data as PromoCode;
}
export async function applyReferral(code: string): Promise<void> {
  const { error } = await supabase.rpc('apply_referral', { p_code: code });
  if (error) throw new Error(error.message);
}
export async function giftVoucher(id: string, cancel = false): Promise<string | null> {
  const { data, error } = await supabase.rpc('gift_voucher', { p_id: id, p_cancel: cancel });
  if (error) throw new Error(error.message);
  return data as string | null;
}
export async function claimVoucher(code: string): Promise<Voucher> {
  const { data, error } = await supabase.rpc('claim_voucher', { p_code: code });
  if (error) throw new Error(error.message);
  return data as Voucher;
}
