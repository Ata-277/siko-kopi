import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import type { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { isSafeInAppPath } from '@/lib/routes';
import { supabase } from '@/lib/supabase';
import { APP_VERSION, logEvent } from '@/lib/telemetry';

// Android tidak mengizinkan suara dan getaran channel diubah setelah dibuat: ganti salah satunya = ganti juga id-nya,
// di sini dan di fungsi database send_push_for_notification.
export const CHANNEL_ORDER = 'siko-pesanan-2';
export const CHANNEL_STAFF = 'siko-staff-2';
export const CHANNEL_PROMO = 'siko-promo-2';
const OLD_CHANNELS = ['siko-pesanan', 'siko-promo'];
// Ditanam ke APK lewat app.json, jadi baru terdengar setelah build ulang.
export const SOUND = 'notif_siko.wav';

export const BREW_AFTER_SEC = 20;
export const READY_AFTER_SEC = 45;

export const PUSH_UNAVAILABLE_IN_EXPO_GO =
  Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export type OrderStatus = 'active' | 'cancelled';

export interface OrderTracking {
  code: string;
  summary: string;
  total: number;
  createdAt: number;
  brewAt: number;
  readyAt: number;
  notificationIds: string[];
  status: OrderStatus;
}

export interface DailyReminder {
  id: string;
  hour: number;
  minute: number;
}

const orderKey = (code: string) => `siko_order_${code}`;
const LAST_ORDER_KEY = 'siko_last_order';
const REMINDER_KEY = 'siko_daily_reminder';

async function readJson<T>(key: string): Promise<T | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(key, JSON.stringify(value)).catch(() => {});
}

let channelsReady = false;

async function setupChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ORDER, {
      name: 'Status pesanan',
      description: 'Pesanan diterima, diseduh, dan siap diambil',
      importance: Notifications.AndroidImportance.MAX,
      sound: SOUND,
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
    });
    // Lebih panjang, supaya terasa di saku waktu kafe ramai.
    await Notifications.setNotificationChannelAsync(CHANNEL_STAFF, {
      name: 'Pekerjaan kafe',
      description: 'Pesanan baru, reservasi, laporan, dan meja yang perlu dibersihkan',
      importance: Notifications.AndroidImportance.MAX,
      sound: SOUND,
      vibrationPattern: [0, 500, 200, 500, 200, 500],
      enableVibrate: true,
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_PROMO, {
      name: 'Promo & pengingat ngopi',
      description: 'Diskon, menu baru, dan pengingat harian',
      importance: Notifications.AndroidImportance.HIGH,
      sound: SOUND,
      vibrationPattern: [0, 200],
      enableVibrate: true,
    });
    await Promise.all(OLD_CHANNELS.map((id) => Notifications.deleteNotificationChannelAsync(id)));
  } catch (e) {
    console.warn('Channel notifikasi:', e);
  }
  channelsReady = true;
}

export async function getPermissionStatus(): Promise<Notifications.PermissionStatus> {
  if (Platform.OS === 'web') return 'denied' as Notifications.PermissionStatus;
  return (await Notifications.getPermissionsAsync()).status;
}

export async function ensureNotificationsReady(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await setupChannels();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function startOrderTracking(order: { code: string; summary: string; total: number }): Promise<OrderTracking | null> {
  if (!(await ensureNotificationsReady())) return null;

  const screen = `/pesanan/${order.code}`;
  const now = Date.now();
  const data = { screen, orderId: order.code };

  // >>> LIVE [NOTIF] munculkan notif pesanan: ubah title, body, seconds
  const received = await Notifications.scheduleNotificationAsync({
    content: {
      title: `Pesanan ${order.code} diterima`,
      body: `${order.summary}. Barista segera menyiapkan pesananmu.`,
      sound: SOUND,
      data,
    },
    trigger: { channelId: CHANNEL_ORDER },
  });

  const brewing = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Kopimu sedang diseduh',
      body: `Pesanan ${order.code} lagi di tangan barista. Sebentar lagi siap.`,
      sound: SOUND,
      data,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: BREW_AFTER_SEC,
      channelId: CHANNEL_ORDER,
    },
  });

  const ready = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Pesanan siap diambil',
      body: `${order.code} sudah menunggu di meja pickup Siko Kopi.`,
      sound: SOUND,
      data,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: READY_AFTER_SEC,
      channelId: CHANNEL_ORDER,
    },
  });

  const tracking: OrderTracking = {
    ...order,
    createdAt: now,
    brewAt: now + BREW_AFTER_SEC * 1000,
    readyAt: now + READY_AFTER_SEC * 1000,
    notificationIds: [received, brewing, ready],
    status: 'active',
  };
  await writeJson(orderKey(order.code), tracking);
  await writeJson(LAST_ORDER_KEY, order.code);
  return tracking;
}

export async function getOrderTracking(code: string): Promise<OrderTracking | null> {
  return readJson<OrderTracking>(orderKey(code));
}

// Akun keluar: pengingat dan notifikasinya tidak boleh muncul untuk yang masuk berikutnya di HP ini.
export async function clearAccountNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Promise.allSettled([
    Notifications.cancelAllScheduledNotificationsAsync(),
    Notifications.dismissAllNotificationsAsync(),
    ...[REMINDER_KEY, ADMIN_REPORT_KEY, LAST_ORDER_KEY].map((key) => SecureStore.deleteItemAsync(key)),
  ]);
}

export async function cancelOrderTracking(code: string): Promise<OrderTracking | null> {
  const tracking = await getOrderTracking(code);
  if (!tracking || tracking.status === 'cancelled') return tracking;

  for (const id of tracking.notificationIds) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }

  const cancelled: OrderTracking = { ...tracking, status: 'cancelled' };
  await writeJson(orderKey(code), cancelled);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Pesanan ${code} dibatalkan`,
      body: 'Pengingat status pesanan sudah dihentikan.',
      sound: SOUND,
      data: { screen: `/pesanan/${code}`, orderId: code },
    },
    trigger: { channelId: CHANNEL_ORDER },
  });
  return cancelled;
}

export async function getDailyReminder(): Promise<DailyReminder | null> {
  return readJson<DailyReminder>(REMINDER_KEY);
}

export async function setDailyReminder(hour: number, minute: number): Promise<DailyReminder | null> {
  if (!(await ensureNotificationsReady())) return null;
  const previous = await getDailyReminder();
  if (previous) await Notifications.cancelScheduledNotificationAsync(previous.id);

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Waktunya ngopi di Siko Kopi',
      body: 'Es Kopi Aren favoritmu siap diseduh. Pesan sekarang, ambil tanpa antre.',
      sound: SOUND,
      data: { screen: '/menu' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL_PROMO,
    },
  });

  const reminder = { id, hour, minute };
  await writeJson(REMINDER_KEY, reminder);
  return reminder;
}

export async function disableDailyReminder(): Promise<void> {
  const previous = await getDailyReminder();
  if (previous) await Notifications.cancelScheduledNotificationAsync(previous.id);
  if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(REMINDER_KEY).catch(() => {});
}

export const PROMO_PAYLOAD = {
  title: 'Promo Senja 20%',
  body: 'Caramel Macchiato diskon 20% sampai jam 18.00. Pakai kode SENJA20.',
  // >>> LIVE [REDIRECT] tujuan saat notif promo diketuk: ubah screen
  data: { screen: '/product/7', promoCode: 'SENJA20' },
};

// >>> LIVE [NOTIF] notif promo lokal, jeda = delaySec
export async function sendLocalPromo(delaySec = 5): Promise<boolean> {
  if (!(await ensureNotificationsReady())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { ...PROMO_PAYLOAD, sound: SOUND },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delaySec,
      channelId: CHANNEL_PROMO,
    },
  });
  return true;
}

// >>> LIVE [PUSH] ambil token Expo
export async function getPushToken(): Promise<string> {
  if (!Device.isDevice) throw new Error('Token push hanya bisa diambil di HP asli, bukan emulator.');
  if (PUSH_UNAVAILABLE_IN_EXPO_GO) {
    throw new Error('Expo Go Android tidak mendukung push jarak jauh sejak SDK 53. Pakai development build.');
  }
  if (!(await ensureNotificationsReady())) throw new Error('Izin notifikasi ditolak.');

  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await registerPushToken(data);
  return data;
}

let registeredToken: string | null = null;
export const isRemotePushActive = () => registeredToken !== null;

// >>> LIVE [PUSH] simpan token ke Supabase
async function registerPushToken(token: string): Promise<void> {
  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS,
    p_app_version: APP_VERSION,
  });
  if (!error) registeredToken = token;
  logEvent('push', error ? `token belum tersimpan: ${error.message}` : 'token tersimpan di server');
}

export async function syncPushToken(): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice || PUSH_UNAVAILABLE_IN_EXPO_GO) return;
  try {
    await getPushToken();
  } catch (e) {
    logEvent('push', `token tidak didaftarkan: ${e instanceof Error ? e.message : 'unknown'}`);
  }
}

export async function unregisterPushToken(): Promise<void> {
  if (!registeredToken) return;
  await supabase.rpc('unregister_push_token', { p_token: registeredToken });
  registeredToken = null;
}

const etaId = (orderId: number) => `eta-${orderId}`;

export async function scheduleEtaReminder(order: { id: number; code: string }, finishAt: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const seconds = Math.round((finishAt - Date.now()) / 1000);
  await Notifications.cancelScheduledNotificationAsync(etaId(order.id)).catch(() => {});
  if (seconds < 2 || !(await ensureNotificationsReady())) return;
  await Notifications.scheduleNotificationAsync({
    identifier: etaId(order.id),
    content: {
      title: 'Pesananmu hampir siap',
      body: `${order.code} diperkirakan selesai sekarang. Cek statusnya, ya.`,
      sound: SOUND,
      data: { screen: `/pesanan/${order.code}` },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: CHANNEL_ORDER },
  }).catch(() => {});
}

export async function cancelEtaReminder(orderId: number): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(etaId(orderId)).catch(() => {});
}

// Pengingat acara kafe, 1 jam sebelum mulai. false = izin ditolak atau acaranya terlalu dekat.
export async function scheduleEventReminder(event: { id: number; title: string; starts_at: string }): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const at = new Date(event.starts_at).getTime() - 60 * 60 * 1000;
  if (at < Date.now() + 5000 || !(await ensureNotificationsReady())) return false;
  const identifier = `event-${event.id}`;
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title: event.title, body: 'Mulai 1 jam lagi di Siko Kopi. Sampai ketemu!', sound: SOUND, data: { screen: '/kafe' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL_PROMO },
  });
  return true;
}

const ADMIN_REPORT_ID = 'admin-report';
const ADMIN_REPORT_KEY = 'siko_admin_report';

export async function getAdminReportReminder(): Promise<{ hour: number; minute: number } | null> {
  return readJson<{ hour: number; minute: number }>(ADMIN_REPORT_KEY);
}

export async function setAdminReportReminder(hour: number, minute: number): Promise<boolean> {
  if (!(await ensureNotificationsReady())) return false;
  await Notifications.cancelScheduledNotificationAsync(ADMIN_REPORT_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: ADMIN_REPORT_ID,
    content: {
      title: 'Waktunya cek laporan',
      body: 'Lihat omzet dan menu terlaris hari ini di Siko Kopi.',
      sound: SOUND,
      data: { screen: '/admin/ringkasan' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL_STAFF },
  });
  await writeJson(ADMIN_REPORT_KEY, { hour, minute });
  return true;
}

export async function disableAdminReportReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(ADMIN_REPORT_ID).catch(() => {});
  await SecureStore.deleteItemAsync(ADMIN_REPORT_KEY).catch(() => {});
}

// >>> LIVE [PUSH] kirim push jarak jauh dari aplikasi
export async function sendRemotePromo(token: string): Promise<void> {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: token, sound: SOUND, channelId: CHANNEL_PROMO, ...PROMO_PAYLOAD }),
  });
  const json = await res.json().catch(() => null);
  const ticket = Array.isArray(json?.data) ? json.data[0] : json?.data;
  if (!res.ok || ticket?.status === 'error') {
    throw new Error(ticket?.message ?? `Expo Push Server menolak (HTTP ${res.status})`);
  }
}

type AppRouter = ReturnType<typeof useRouter>;
export type NotificationSource = 'foreground' | 'background' | 'cold-start';

// >>> LIVE [REDIRECT] pindah halaman saat notif diketuk
export function routeFromNotification(
  router: AppRouter,
  response: Notifications.NotificationResponse | null,
  source: NotificationSource
): void {
  if (!response) return;
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const { screen, ...rest } = data;
  logEvent('push', `diketuk (${source}) -> ${String(screen ?? '-')}`);

  if (isSafeInAppPath(screen)) {
    const params: Record<string, string> = { from: source };
    for (const [key, value] of Object.entries(rest)) params[key] = String(value);
    router.push({ pathname: screen as never, params });
  } else {
    router.replace('/');
  }
}
