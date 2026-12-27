import type { Category } from '@/data/products';
import { supabase } from '@/lib/supabase';

export interface ProductInput {
  name: string;
  price: number;
  description?: string;
  image?: string;
  emoji?: string;
  category?: Category;
  kcal?: number | null;
  tasting?: string;
  allergens?: string;
}

// Batas sama dengan fungsi server admin_save_product.
export const MENU_LIMITS = { nameMin: 2, nameMax: 40, descMax: 140, priceMin: 1000, priceMax: 1000000, priceStep: 500, kcalMax: 3000, tastingMax: 60, allergensMax: 80 };

export function validateProduct(p: ProductInput): string | null {
  const name = p.name.trim();
  if (name.length < MENU_LIMITS.nameMin || name.length > MENU_LIMITS.nameMax) return 'Nama menu 2–40 huruf.';
  if (!Number.isInteger(p.price) || p.price < MENU_LIMITS.priceMin || p.price > MENU_LIMITS.priceMax) {
    return 'Harga Rp1.000 – Rp1.000.000.';
  }
  if (p.price % MENU_LIMITS.priceStep !== 0) return 'Harga harus kelipatan Rp500.';
  if ((p.description ?? '').trim().length > MENU_LIMITS.descMax) return 'Deskripsi maksimal 140 huruf.';
  if (p.kcal && (p.kcal < 0 || p.kcal > MENU_LIMITS.kcalMax)) return 'Kalori 0 – 3000.';
  return null;
}

const SERVER_ERRORS: Record<string, string> = {
  not_admin: 'Hanya admin yang bisa mengubah menu.',
  owner_only: 'Hanya owner yang bisa mengubah menu.',
  duplicate_name: 'Menu dengan nama itu sudah ada.',
  invalid_name: 'Nama menu 2–40 huruf.',
  invalid_price: 'Harga Rp1.000 – Rp1.000.000, kelipatan Rp500.',
  invalid_description: 'Deskripsi maksimal 140 huruf.',
  invalid_emoji: 'Emoji terlalu panjang.',
  invalid_image: 'Foto menu tidak valid.',
  invalid_info: 'Info rasa atau alergen terlalu panjang.',
  product_not_found: 'Menu ini sudah tidak ada.',
  admin_save_product: 'Database belum diperbarui. Jalankan migrasi kafe_lengkap di Supabase.',
};
const messageOf = (raw: string) => SERVER_ERRORS[Object.keys(SERVER_ERRORS).find((k) => raw.includes(k)) ?? ''] ?? 'Gagal menyimpan menu. Coba lagi.';

type SaveResult = { ok: true } | { ok: false; message: string };

// id null = menu baru.
export async function saveProduct(id: number | null, p: ProductInput): Promise<SaveResult> {
  const { error } = await supabase.rpc('admin_save_product', {
    p_id: id,
    p_data: { ...p, name: p.name.trim(), kcal: p.kcal ? String(p.kcal) : '' },
  });
  return error ? { ok: false, message: messageOf(error.message) } : { ok: true };
}

export async function setProductFlags(id: number, available: boolean, hidden: boolean): Promise<SaveResult> {
  const { error } = await supabase.rpc('admin_set_product_flags', { p_id: id, p_available: available, p_hidden: hidden });
  return error ? { ok: false, message: messageOf(error.message) } : { ok: true };
}
