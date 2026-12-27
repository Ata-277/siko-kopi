import type { Hours } from '@/lib/cafe-time';
import { tableError } from '@/lib/cafe-map';
import { supabase } from '@/lib/supabase';

export interface CafeInfo {
  branch_id: string;
  hours: Hours;
  is_paused: boolean;
  delivery_paused: boolean;
  about: string | null;
  address: string | null;
  maps_url: string | null;
  whatsapp: string | null;
  facilities: string[];
}

export interface CafeStatus {
  is_open: boolean;
  is_paused: boolean;
  delivery_paused: boolean;
  closes_at: string | null;
  opens_at: string | null;
  active_orders: number;
}

export interface Announcement { id: number; body: string; expires_at: string }
export interface CafeEvent { id: number; title: string; description: string | null; starts_at: string }

export type Purpose = 'nongkrong' | 'wfc' | 'acara';
export const PURPOSE_LABEL: Record<Purpose, string> = { nongkrong: 'Nongkrong', wfc: 'Kerja bareng (WFC)', acara: 'Acara privat' };

export interface Reservation {
  id: number;
  name: string;
  starts_at: string;
  pax: number;
  purpose: Purpose;
  note: string | null;
  // null = dipilihkan kafe.
  table_code?: string | null;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
  admin_note: string | null;
}

export type ComplaintCategory = 'salah' | 'tumpah' | 'lama' | 'aplikasi' | 'lainnya';
export const COMPLAINT_LABEL: Record<ComplaintCategory, string> = {
  salah: 'Pesanan salah', tumpah: 'Tumpah/rusak', lama: 'Terlalu lama', aplikasi: 'Masalah aplikasi', lainnya: 'Lainnya',
};
export interface Complaint {
  id: number;
  category: ComplaintCategory;
  message: string;
  reply: string | null;
  status: 'open' | 'resolved';
  created_at: string;
  photo?: string | null;
  order?: { code: string } | null;
}

export interface PromoCode {
  code: string;
  description: string;
  kind: 'amount' | 'percent';
  value: number;
  max_discount: number | null;
  min_total: number;
  max_uses: number | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface ProductReview { rating: number; tags: string[]; comment: string | null; author: string; created_at: string; photo?: string | null }
export interface MyReview { order_item_id: number; rating: number; tags: string[]; comment: string | null; photo?: string | null }
export interface Rating { average: number; total: number }

type Result<T> = { data: T | null; error: { message: string } | null };
function unwrap<T>(r: Result<T>): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
async function run(q: PromiseLike<{ error: { message: string } | null }>): Promise<void> {
  const { error } = await q;
  if (error) throw new Error(error.message);
}

const ERRORS: [string, string][] = [
  ['promo_invalid', 'Kode ini nggak berlaku.'],
  ['promo_expired', 'Kode ini sudah kedaluwarsa.'],
  ['promo_used', 'Kode ini sudah pernah kamu pakai.'],
  ['promo_full', 'Kuota kode ini sudah habis.'],
  ['referral_invalid', 'Kode temanmu nggak ketemu.'],
  ['referral_self', 'Itu kodemu sendiri.'],
  ['referral_used', 'Kamu sudah pernah memakai kode ajakan.'],
  ['referral_not_new', 'Kode ajakan hanya untuk yang belum pernah pesan.'],
  ['gift_invalid', 'Kode kado salah, sudah dipakai, atau kedaluwarsa.'],
  ['gift_self', 'Itu kado buatanmu sendiri. Kirim ke temanmu, ya.'],
  ['voucher_invalid', 'Voucher ini sudah tidak bisa dipakai.'],
  ['reservation_time', 'Reservasi minimal 1 jam dari sekarang, maksimal 30 hari ke depan.'],
  ['reservation_limit', 'Kamu masih punya 3 reservasi yang menunggu jawaban.'],
  ['reservation_closed', 'Reservasi ini sudah diproses.'],
  ['schedule_closed', 'Kafe tutup di jam itu.'],
  ['order_not_found', 'Kode pesanan itu nggak ada di akunmu.'],
  ['complaint_limit', 'Masih ada 5 laporanmu yang belum dibalas.'],
  ['complaint_closed', 'Laporan ini sudah dibalas.'],
  ['reply_required', 'Tulis balasannya dulu.'],
  ['review_not_allowed', 'Hanya pesanan yang sudah selesai yang bisa diulas.'],
  ['active_orders', 'Masih ada pesanan aktif. Batalkan atau tunggu selesai dulu.'],
  ['admin_cannot_delete', 'Akun admin tidak bisa dihapus dari aplikasi.'],
  ['birthday_invalid', 'Tanggal itu nggak ada di kalender.'],
  ['birthday_locked', 'Tanggal ulang tahunmu sudah tersimpan.'],
  ['invalid_photo', 'Fotonya nggak bisa dipakai. Coba unggah ulang.'],
  ['group_not_found', 'Kode patungan salah atau sudah ditutup.'],
  ['group_exists', 'Kamu masih ikut patungan lain. Keluar dulu dari situ.'],
  ['group_closed', 'Patungan ini sudah ditutup.'],
  ['group_full', 'Patungan ini sudah penuh (15 orang).'],
  ['group_items_limit', 'Satu patungan maksimal 30 jenis pesanan.'],
  ['group_host_only', 'Hanya tuan rumah yang bisa memesan.'],
  ['owner_only', 'Ini hanya bisa dilakukan owner.'],
  ['staff_not_found', 'Email itu belum terdaftar. Minta dia daftar di aplikasi dulu.'],
  ['staff_is_owner', 'Akun itu owner, jadi tidak bisa diubah dari sini.'],
  ['shift_open', 'Masih ada shift yang berjalan. Tutup dulu, ya.'],
  ['shift_closed', 'Shift ini sudah ditutup.'],
  ['non_cash_too_big', 'Nontunai lebih besar dari penjualan shift ini. Cek lagi angkanya.'],
  ['Could not find the', 'Fitur ini belum aktif. Jalankan SQL terbaru di Supabase dulu.'],
  ['duplicate key', 'Data itu sudah ada.'],
  ['check constraint', 'Ada isian yang belum sesuai.'],
  ['not_admin', 'Khusus admin kedai.'],
  ['forbidden', 'Kamu tidak punya izin untuk aksi ini.'],
  ['JWT', 'Sesi habis, silakan masuk lagi.'],
  ['not_authenticated', 'Masuk dulu, ya.'],
  ['etch', 'Koneksi internet terputus.'],
  ['Network', 'Koneksi internet terputus.'],
];
export function cafeError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return tableError(raw) ?? ERRORS.find(([key]) => raw.includes(key))?.[1] ?? 'Gagal, coba lagi.';
}

// ---------- Info kafe ----------
export async function fetchCafeInfo(branchId: string): Promise<CafeInfo | null> {
  return unwrap(await supabase.from('cafe_info').select('*').eq('branch_id', branchId).maybeSingle());
}
export async function fetchCafeStatus(branchId: string): Promise<CafeStatus | null> {
  const rows = unwrap<CafeStatus[]>(await supabase.rpc('cafe_status', { p_branch_id: branchId }));
  return rows[0] ?? null;
}
export const saveCafeInfo = (branchId: string, patch: Partial<CafeInfo>) =>
  run(supabase.from('cafe_info').update(patch).eq('branch_id', branchId));

export async function fetchAnnouncements(): Promise<Announcement[]> {
  return unwrap(await supabase.from('announcements').select('*').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(5));
}
export const addAnnouncement = (body: string, expiresAt: string) =>
  run(supabase.from('announcements').insert({ body: body.trim(), expires_at: expiresAt }));
export const deleteAnnouncement = (id: number) => run(supabase.from('announcements').delete().eq('id', id));
export async function broadcast(title: string, body: string): Promise<number> {
  return unwrap(await supabase.rpc('admin_broadcast', { p_title: title, p_body: body }));
}

export async function fetchEvents(): Promise<CafeEvent[]> {
  // Acara yang sedang berjalan (mulai kurang dari 6 jam lalu) masih ditampilkan.
  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  return unwrap(await supabase.from('cafe_events').select('*').gt('starts_at', since).order('starts_at').limit(20));
}
export const addEvent = (e: { title: string; description: string | null; starts_at: string }) => run(supabase.from('cafe_events').insert(e));
export const deleteEvent = (id: number) => run(supabase.from('cafe_events').delete().eq('id', id));

// ---------- Reservasi (RLS: pelanggan hanya melihat miliknya, admin cabangnya) ----------
export async function fetchReservations(): Promise<Reservation[]> {
  return unwrap(await supabase.from('reservations').select('*').order('starts_at', { ascending: false }).limit(50));
}
// p_table dikirim hanya kalau dipilih: database tanpa migrasi status_meja belum mengenal parameter ini.
export const createReservation = (branchId: string, startsAt: string, pax: number, purpose: Purpose, note: string, table: string | null) =>
  run(supabase.rpc('create_reservation', { p_branch_id: branchId, p_starts_at: startsAt, p_pax: pax, p_purpose: purpose, p_note: note, ...(table ? { p_table: table } : {}) }));
export const cancelReservation = (id: number) => run(supabase.rpc('cancel_reservation', { p_id: id }));
export const decideReservation = (id: number, accept: boolean, note: string) =>
  run(supabase.rpc('admin_decide_reservation', { p_id: id, p_accept: accept, p_note: note }));

// ---------- Laporan ----------
export async function fetchComplaints(): Promise<Complaint[]> {
  return unwrap(await supabase.from('complaints').select('*, order:orders(code)').order('created_at', { ascending: false }).limit(50)) as unknown as Complaint[];
}
// p_photo dikirim hanya kalau ada: database tanpa migrasi patungan belum mengenal parameter ini.
export const submitComplaint = (branchId: string, category: ComplaintCategory, message: string, orderCode: string, photo: string | null) =>
  run(supabase.rpc('submit_complaint', { p_branch_id: branchId, p_category: category, p_message: message, p_order_code: orderCode, ...(photo ? { p_photo: photo } : {}) }));
export const replyComplaint = (id: number, reply: string, voucher: boolean) =>
  run(supabase.rpc('admin_reply_complaint', { p_id: id, p_reply: reply, p_voucher: voucher }));

// ---------- Ulasan ----------
export async function fetchRatings(): Promise<Map<number, Rating>> {
  const { data, error } = await supabase.rpc('product_ratings');
  if (error || !Array.isArray(data)) return new Map();
  return new Map(data.map((r: { product_id: number; average: number; total: number }) => [Number(r.product_id), { average: Number(r.average), total: r.total }]));
}
export async function fetchProductReviews(productId: number): Promise<ProductReview[]> {
  const { data, error } = await supabase.rpc('product_reviews', { p_product_id: productId });
  return error || !data ? [] : data;
}
export async function fetchMyReviews(itemIds: number[]): Promise<MyReview[]> {
  const { data, error } = await supabase.from('reviews').select('*').in('order_item_id', itemIds);
  return error || !data ? [] : data;
}
export interface AdminReview extends MyReview { product_id: number; created_at: string }
export async function fetchAllReviews(): Promise<AdminReview[]> {
  return unwrap(await supabase.from('reviews').select('*').order('created_at', { ascending: false }).limit(50));
}
export const submitReview = (itemId: number, rating: number, tags: string[], comment: string, photo: string | null) =>
  run(supabase.rpc('submit_review', { p_order_item_id: itemId, p_rating: rating, p_tags: tags, p_comment: comment, ...(photo ? { p_photo: photo } : {}) }));
export const removeReviewPhoto = (itemId: number) => run(supabase.rpc('admin_remove_review_photo', { p_order_item_id: itemId }));

export async function fetchPopularIds(): Promise<number[]> {
  const { data, error } = await supabase.rpc('popular_products');
  return error || !Array.isArray(data) ? [] : data.map((r: { product_id: number }) => Number(r.product_id));
}

// ---------- Kode promo (admin) ----------
export async function fetchPromoCodes(): Promise<PromoCode[]> {
  return unwrap(await supabase.from('promo_codes').select('*').order('created_at', { ascending: false }));
}
export const addPromoCode = (p: PromoCode) => run(supabase.from('promo_codes').insert(p));
export const setPromoActive = (code: string, active: boolean) => run(supabase.from('promo_codes').update({ is_active: active }).eq('code', code));

// ---------- Akun ----------
export const deleteMyAccount = () => run(supabase.rpc('delete_my_account'));
export const setPromoNotif = (userId: string, on: boolean) => run(supabase.from('profiles').update({ promo_notif: on }).eq('id', userId));
export async function fetchPromoNotif(userId: string): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('promo_notif').eq('id', userId).maybeSingle();
  return (data as { promo_notif?: boolean } | null)?.promo_notif ?? true;
}
