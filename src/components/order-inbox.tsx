import { Ionicons } from '@expo/vector-icons';
import { Href, router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Btn, IconName, SheetTitle } from '@/components/ui';
import { staggerIn } from '@/constants/motion';
import { Accent, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';
import { clockWib, pastDay } from '@/lib/cafe-time';
import { AppNotification, fetchNotifications, markNotificationsRead, subscribeNotifications, unsubscribe } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

const FIRST = 20;
const KIND: Record<string, { icon: IconName; bg: Accent }> = {
  payment: { icon: 'card', bg: 'peach' },
  reward: { icon: 'gift', bg: 'pink' },
  promo: { icon: 'megaphone', bg: 'yellow' },
  reservation: { icon: 'calendar', bg: 'lilac' },
};
const ORDER = { icon: 'cafe', bg: 'orange' } as const;

// Kabar dari kafe, dikelompokkan per hari. onUnread = berapa yang belum pernah dibuka.
export default function OrderInbox({ onUnread }: { onUnread: (count: number) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<AppNotification[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await fetchNotifications();
      const unread = list.filter((n) => !n.read_at).map((n) => n.id);
      setItems(list);
      setState('ready');
      onUnread(unread.length);
      markNotificationsRead(unread).catch(() => {});
    } catch {
      // Offline: daftar terakhir tetap tampil.
      setState('failed');
    }
  }, [userId, onUnread]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (!userId) return;
    const channel = subscribeNotifications(userId, () => load());
    return () => unsubscribe(channel);
  }, [userId, load]);

  if (!userId) return null;

  const target = (n: AppNotification): Href | null => (n.screen ? (n.screen as Href) : n.order?.code ? routes.order(n.order.code) : null);
  const now = Date.now();
  const shown = all ? items : items.slice(0, FIRST);
  const days = shown.reduce<{ day: string; list: AppNotification[] }[]>((acc, n) => {
    const day = pastDay(new Date(n.created_at).getTime(), now);
    if (acc.at(-1)?.day === day) acc.at(-1)?.list.push(n);
    else acc.push({ day, list: [n] });
    return acc;
  }, []);

  if (items.length === 0) {
    return (
      <View>
        <SheetTitle>Kotak masuk</SheetTitle>
        {state === 'loading' ? (
          [0, 1, 2].map((i) => (
            <View key={i} style={[styles.row, i > 0 && styles.divider]} aria-busy>
              <View style={styles.tile} />
              <View style={{ flex: 1, gap: 8 }}><View style={[styles.bar, { width: '60%' }]} /><View style={styles.bar} /></View>
            </View>
          ))
        ) : state === 'failed' ? (
          <View style={styles.failed}>
            <Text style={[styles.empty, { flex: 1 }]}>Kotak masukmu belum bisa dimuat.</Text>
            <Btn title="Coba lagi" small bg={Senja.field} onPress={load} />
          </View>
        ) : (
          <Text style={styles.empty}>Belum ada kabar. Status pesanan, voucher, dan jawaban reservasi muncul di sini.</Text>
        )}
      </View>
    );
  }

  let index = 0;
  return (
    <View>
      {days.map(({ day, list }) => (
        <View key={day}>
          <SheetTitle>{day}</SheetTitle>
          {list.map((n, i) => {
            const kind = KIND[n.kind] ?? ORDER;
            const to = target(n);
            const time = clockWib(n.created_at);
            return (
              <Animated.View key={n.id} entering={staggerIn(index++)}>
                <Pressable
                  onPress={to ? () => router.push(to) : undefined}
                  disabled={!to}
                  accessibilityRole={to ? 'button' : 'text'}
                  accessibilityLabel={`${n.read_at ? '' : `${t('Baru')}. `}${t(n.title)}. ${t(n.body)}. ${time}`}
                  style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && { opacity: 0.6 }]}>
                  <View style={[styles.tile, { backgroundColor: Senja[kind.bg] }]}>
                    <Ionicons name={kind.icon} size={20} color={Senja.ink} />
                    {!n.read_at && <View style={styles.dot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.head}>
                      <Text style={[styles.title, !n.read_at && { fontWeight: '900' }]}>{n.title}</Text>
                      <Text raw style={styles.time}>{time}</Text>
                    </View>
                    <Text style={styles.body}>{n.body}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ))}
      {!all && items.length > FIRST && <Btn title={`Tampilkan ${items.length - FIRST} lagi`} bg={Senja.field} style={{ marginTop: 12, marginRight: 4 }} onPress={() => setAll(true)} />}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  tile: { width: 42, height: 42, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: Senja.field },
  dot: { position: 'absolute', top: -7, right: -7, width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.pink },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  title: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '700', color: Senja.ink },
  time: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.inkSoft },
  body: { marginTop: 1, fontSize: 14, lineHeight: 19, fontWeight: '500', color: Senja.ink },
  bar: { height: 14, borderRadius: 5, backgroundColor: Senja.faint },
  empty: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  failed: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
