import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';

import type { MethodState } from '@/components/checkout-method';
import type { Deal } from '@/components/voucher-picker';
import { formatRupiah } from '@/data/products';
import type { CafeStatus } from '@/lib/cafe-api';
import { showMessage } from '@/lib/confirm';
import { translate } from '@/lib/i18n';
import type { OrderExtra } from '@/lib/orders-api';
import { discountOf, Drink, TUMBLER_DISCOUNT } from '@/lib/rewards';
import { logEvent } from '@/lib/telemetry';

// Dipakai Keranjang dan Patungan. Hanya pratinjau: angka akhirnya dihitung server (place_order).
export interface Bill {
  subtotal: number;
  dealOff: number;
  dealLabel: string;
  tumblerOff: number;
  tip: number;
  total: number;
}

export function billOf(subtotal: number, drinks: Drink[], method: MethodState, deal: Deal | null): Bill {
  const dealOff = !deal ? 0 : discountOf(deal.type === 'voucher' ? deal.voucher : deal.promo, subtotal, drinks);
  const tumblerOff = method.tumbler && method.fulfillment !== 'delivery' ? Math.min(TUMBLER_DISCOUNT, subtotal - dealOff) : 0;
  return {
    subtotal,
    dealOff,
    dealLabel: !deal ? '' : deal.type === 'voucher' ? deal.voucher.title : `Kode ${deal.promo.code}`,
    tumblerOff,
    tip: method.tip,
    total: subtotal - dealOff - tumblerOff + method.tip,
  };
}

export const orderExtra = (method: MethodState, deal: Deal | null): OrderExtra => ({
  ...(method.pickupAt ? { pickup_at: new Date(method.pickupAt).toISOString() } : {}),
  ...(method.fulfillment === 'dine_in' && method.tableNo.trim() ? { table_no: method.tableNo.trim() } : {}),
  ...(deal?.type === 'voucher' ? { voucher_id: deal.voucher.id } : deal ? { promo_code: deal.promo.code } : {}),
  ...(method.tumbler && method.fulfillment !== 'delivery' ? { tumbler: true as const } : {}),
  ...(method.noStraw ? { no_straw: true as const } : {}),
  ...(method.tip > 0 ? { tip: method.tip } : {}),
});

interface Readiness {
  isOnline: boolean;
  checkoutOpen: boolean;
  soldOut: boolean;
  hasBranch: boolean;
  status: CafeStatus | null;
  method: MethodState;
  dealTooSmall: boolean;
}

// Alasan belum bisa pesan, dari yang paling penting. null = siap pesan.
export function blockedReason({ isOnline, checkoutOpen, soldOut, hasBranch, status, method, dealTooSmall }: Readiness): string | null {
  if (!isOnline) return 'Kamu offline. Keranjang aman tersimpan, pesan begitu sinyal kembali.';
  if (!checkoutOpen) return 'Pemesanan lewat aplikasi lagi ditutup sementara. Keranjangmu tetap tersimpan.';
  if (soldOut) return 'Ada menu atau pilihan yang habis. Hapus dulu dari daftar.';
  if (!hasBranch) return 'Kafe belum tersambung, coba lagi sebentar.';
  if (status?.is_paused) return 'Kafe tutup sementara. Keranjangmu tetap tersimpan.';
  if (status && !status.is_open && !method.pickupAt) return 'Kafe lagi tutup. Pilih Bawa pulang, lalu Jadwalkan jam ambilnya.';
  if (method.fulfillment === 'delivery' && status?.delivery_paused) return 'Antar lagi dijeda. Pilih cara ambil yang lain.';
  if (method.fulfillment === 'delivery' && method.address.trim().length < 10) return 'Isi alamat antar dulu (minimal 10 karakter).';
  if (dealTooSmall) return 'Isi keranjangmu belum cocok dengan potongan yang dipilih.';
  return null;
}

// Sidik jari/PIN sebelum pesanan dikirim. HP tanpa kunci layar langsung lolos.
export async function confirmIdentity(total: number): Promise<boolean> {
  const ready = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  if (!ready) return true;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: translate(`Konfirmasi pesanan ${formatRupiah(total)}`),
    cancelLabel: translate('Batal'),
    fallbackLabel: translate('Pakai PIN'),
  });
  if (result.success) return true;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  logEvent('checkout', `verifikasi gagal: ${result.error}`);
  if (result.error !== 'user_cancel' && result.error !== 'system_cancel') showMessage('Verifikasi gagal', 'Pesanan dibatalkan, coba lagi.');
  return false;
}
