import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useCart } from '@/context/cart-context';
import { CHANNEL_ORDER, CHANNEL_STAFF, ensureNotificationsReady, isRemotePushActive, SOUND } from '@/lib/notifications';
import { AppNotification, subscribeNotifications, unsubscribe } from '@/lib/orders-api';
import { logEvent } from '@/lib/telemetry';

const codeOf = (orderId: number) => `SK-${String(orderId).padStart(6, '0')}`;

// >>> LIVE [REDIRECT] tentukan halaman tujuan dari jenis notif
export function screenFor(n: Pick<AppNotification, 'kind' | 'order_id' | 'screen'>): string {
  if (n.screen) return n.screen;
  if (!n.order_id) return '/notifikasi';
  return n.kind.startsWith('admin_') ? '/admin?bucket=new' : `/pesanan/${codeOf(n.order_id)}`;
}

export function useOrderNotifications(userId: string | null) {
  const { reloadOrders } = useCart();
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const clear = useCallback(() => setLatest(null), []);

  useEffect(() => {
    if (!userId) return;
    const channel = subscribeNotifications(userId, async (n: AppNotification) => {
      logEvent('push', `server: ${n.kind} ${n.title}`);
      reloadOrders();
      if (Platform.OS === 'web') {
        setLatest(n);
        return;
      }
      // >>> LIVE [PUSH] cegah notif dobel kalau push server aktif
      if (isRemotePushActive()) return;
      if (!(await ensureNotificationsReady())) {
        setLatest(n);
        return;
      }
      // >>> LIVE [NOTIF] notif dari data server (Supabase Realtime)
      await Notifications.scheduleNotificationAsync({
        identifier: `server-${n.id}`,
        content: { title: n.title, body: n.body, sound: SOUND, data: { screen: screenFor(n), orderId: String(n.order_id ?? '') } },
        trigger: Platform.OS === 'android' ? { channelId: n.kind.startsWith('admin_') ? CHANNEL_STAFF : CHANNEL_ORDER } : null,
      }).catch(() => setLatest(n));
    });
    return () => {
      unsubscribe(channel);
      setLatest(null);
    };
  }, [userId, reloadOrders]);

  return { latest, clear };
}
