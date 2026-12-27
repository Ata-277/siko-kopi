import type { Href } from 'expo-router';

export type AdminSetting = 'jam' | 'promo' | 'acara' | 'ulasan' | 'meja' | 'menu';

const href = (value: unknown) => value as Href;

export const routes = {
  home: href('/'),
  menu: href('/menu'),
  cart: href('/order'),
  // Dari dompet voucher: vouchernya langsung terpasang kalau belanjaannya cukup.
  cartWith: (voucher: string) => href({ pathname: '/order', params: { voucher } }),
  orders: href('/pesanan'),
  profile: href('/user'),
  favorites: href('/favorite'),
  notifications: href('/notifikasi'),
  admin: href('/admin'),
  adminPending: href('/admin?bucket=new'),
  adminSummary: href('/admin/ringkasan'),
  adminMenu: href('/admin/menu'),
  adminCafe: href('/admin/kafe'),
  adminShift: href('/admin/shift'),
  adminCashRecap: href('/admin/rekap'),
  adminDaily: href('/admin/harian'),
  adminTables: href('/admin/meja'),
  adminTable: (code: string) => href({ pathname: '/admin/meja', params: { meja: code } }),
  adminSetting: (bagian: AdminSetting) => href({ pathname: '/admin/atur/[bagian]', params: { bagian } }),
  adminAudit: href('/admin/audit'),
  adminStaff: href('/admin/staf'),
  adminOrder: (id: number) => href({ pathname: '/admin/[id]', params: { id: String(id) } }),
  rewards: href('/hadiah'),
  group: href('/patungan'),
  cafe: href('/kafe'),
  cafeMap: href('/denah'),
  cafeMapBack: href('/denah?back=1'),
  reservation: href('/reservasi'),
  reservationAt: (code: string) => href({ pathname: '/reservasi', params: { meja: code } }),
  help: href('/bantuan'),
  helpFor: (code: string) => href({ pathname: '/bantuan', params: { order: code } }),
  settings: href('/pengaturan'),
  scanTable: href('/pindai'),
  // Dari layar checkout: selesai scan kembali ke layar itu, bukan membuka keranjang baru.
  scanTableBack: href('/pindai?back=1'),
  adminScan: href('/admin/pindai'),
  product: (id: number | string) => href({ pathname: '/product/[id]', params: { id: String(id) } }),
  order: (code: string) => href({ pathname: '/pesanan/[id]', params: { id: code } }),
};

const ALLOWED_PATHS = [/^\/$/, /^\/menu$/, /^\/order$/, /^\/user$/, /^\/favorite$/, /^\/notifikasi$/, /^\/product\/\d+$/, /^\/pesanan$/, /^\/pesanan\/SK-\d{1,12}$/, /^\/admin(\?bucket=new)?$/, /^\/admin\/(profil|ringkasan|menu|kafe|meja)$/, /^\/(hadiah|kafe|reservasi|bantuan|pengaturan|patungan)$/, /^\/admin\/\d{1,12}$/];

export function isSafeInAppPath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length > 64) return false;
  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}
