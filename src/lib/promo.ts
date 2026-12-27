import { Product } from '@/data/products';
import { supabase } from '@/lib/supabase';

// id menu -> harga promo hari ini. Giliran dan diskonnya ditentukan server (fungsi todays_promos).
export type Promos = Map<number, number>;

// null = promo tidak bisa dibaca; menu tampil dengan harga normal.
export async function getTodayPromos(): Promise<Promos | null> {
  const { data, error } = await supabase.rpc('todays_promos');
  if (error || !Array.isArray(data)) return null;
  return new Map(data.map((r: { product_id: number; promo_price: number }) => [Number(r.product_id), r.promo_price]));
}

export const normalPrice = (p: Product): number => p.originalPrice ?? p.price;

export function applyPromos(products: Product[], promos: Promos | null): Product[] {
  if (!promos) return products;
  return products.map((p) => {
    const promo = promos.get(p.id);
    return promo === undefined ? p : { ...p, price: promo, originalPrice: normalPrice(p) };
  });
}

// Menu yang promo besok dan seterusnya: urut id, menyambung dari menu hari ini.
// Aturan giliran yang sama ada di fungsi todays_promos di database; ubah keduanya bersamaan.
export function upcomingPromos(all: Product[], maxDays: number): Product[][] {
  const menu = [...all].sort((a, b) => a.id - b.id);
  const total = menu.length;
  const perDay = menu.filter((p) => p.originalPrice).length;
  if (perDay === 0 || perDay === total) return [];
  const first = menu.findIndex((p, i) => p.originalPrice && !menu[(i - 1 + total) % total].originalPrice);
  const days = Math.min(maxDays, Math.ceil(total / perDay) - 1);
  return Array.from({ length: days }, (_, d) => Array.from({ length: perDay }, (_, i) => menu[(first + perDay * (d + 1) + i) % total]));
}

// Benar kalau ada harga di keranjang yang sudah beda dari harga hari ini (misalnya lewat tengah malam).
export const hasPriceChanged = (products: Product[], promos: Promos): boolean =>
  products.some((p) => p.price !== (promos.get(p.id) ?? normalPrice(p)));

export const discountPercent = (p: Product): number =>
  p.originalPrice ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;
