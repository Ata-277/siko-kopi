import { formatRupiah } from '@/data/products';
import type { AuditEntry } from '@/lib/admin-api';
import { statusLabel, OrderStatus } from '@/lib/order-workflow';

const TITLE: Record<string, string> = {
  menu_added: 'Menambah menu', menu_changed: 'Mengubah menu', menu_deleted: 'Menghapus menu',
  racikan_added: 'Menambah racikan', racikan_changed: 'Mengubah racikan', racikan_deleted: 'Menghapus racikan',
  promo_added: 'Membuat kode promo', promo_changed: 'Mengubah kode promo', promo_deleted: 'Menghapus kode promo',
  kafe_changed: 'Mengubah info kafe',
  order_rejected: 'Menolak pesanan', order_cancelled: 'Membatalkan pesanan',
  voucher_given: 'Memberi voucher', staff_added: 'Menambah staff', staff_removed: 'Mencabut staff', shift_closed: 'Menutup shift',
};
const FIELD: Record<string, string> = {
  price: 'Harga', name: 'Nama', description: 'Deskripsi', image: 'Foto', category: 'Kategori', kcal: 'Kalori', tasting: 'Rasa', allergens: 'Alergen', emoji: 'Emoji',
  is_available: 'Tersedia', is_hidden: 'Disembunyikan', is_active: 'Aktif', is_paused: 'Tutup sementara', delivery_paused: 'Jeda antar', hours: 'Jam buka',
  about: 'Tentang', address: 'Alamat', maps_url: 'Peta', whatsapp: 'WhatsApp', facilities: 'Fasilitas', value: 'Nilai', min_total: 'Minimal belanja', max_discount: 'Maks. potongan',
  max_uses: 'Kuota', expires_at: 'Berlaku sampai', status: 'Status', title: 'Voucher', expected_cash: 'Seharusnya', closing_cash: 'Uang fisik',
};
const MONEY = new Set(['price', 'min_total', 'max_discount', 'expected_cash', 'closing_cash']);
// Terlalu panjang untuk ditampilkan: cukup ditandai berubah.
const LONG = new Set(['hours', 'image', 'maps_url', 'description', 'about', 'facilities']);

export const auditTitle = (e: Pick<AuditEntry, 'action'>) => TITLE[e.action] ?? e.action;

function show(key: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return 'kosong';
  if (typeof value === 'boolean') return value ? 'ya' : 'tidak';
  if (MONEY.has(key)) return formatRupiah(Number(value));
  if (key === 'status') return statusLabel(value as OrderStatus, 'takeaway');
  return String(value);
}

// Satu isian yang berubah. Tanpa from dan to = terlalu panjang untuk ditampilkan.
export interface AuditChange { label: string; from?: string; to?: string }

export function auditChanges(e: Pick<AuditEntry, 'before' | 'after' | 'action'>): AuditChange[] {
  const keys = [...new Set([...Object.keys(e.before ?? {}), ...Object.keys(e.after ?? {})])].filter((k) => FIELD[k]);
  const label = (k: string) => FIELD[k];
  if (e.action === 'shift_closed') return keys.map((k) => ({ label: label(k), to: show(k, e.before?.[k] ?? e.after?.[k]) }));
  // Baru ditambah atau sudah dihapus: tidak ada pasangan untuk dibandingkan.
  if (!e.before) return keys.filter((k) => !LONG.has(k)).map((k) => ({ label: label(k), to: show(k, e.after?.[k]) }));
  if (!e.after) return keys.filter((k) => !LONG.has(k)).map((k) => ({ label: label(k), from: show(k, e.before?.[k]) }));
  return keys.map((k) => (LONG.has(k) ? { label: label(k) } : { label: label(k), from: show(k, e.before?.[k]), to: show(k, e.after?.[k]) }));
}

export type AuditGroup = 'menu' | 'promo' | 'kafe' | 'pesanan' | 'staff';
export const AUDIT_GROUP: Record<AuditGroup, string> = { menu: 'Menu', promo: 'Promo', kafe: 'Kafe', pesanan: 'Pesanan', staff: 'Staff & shift' };
export const auditGroup = (action: string): AuditGroup =>
  /^(menu|racikan)/.test(action) ? 'menu' : /^(promo|voucher)/.test(action) ? 'promo' : /^order/.test(action) ? 'pesanan' : /^(staff|shift)/.test(action) ? 'staff' : 'kafe';
