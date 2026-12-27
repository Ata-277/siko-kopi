import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import PopIn from '@/components/pop-in';
import Skeleton from '@/components/skeleton';
import { Text } from '@/components/text';
import { IconName, Muted, Section, Strong } from '@/components/ui';
import { fadeIn, fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';
import { useCafe } from '@/context/cafe-context';
import { useProducts } from '@/context/products-context';
import { usePartSeen } from '@/hooks/use-seen';
import { fetchComplaints, fetchReservations } from '@/lib/cafe-api';
import { LOW_STOCK, stockLevel } from '@/lib/menu-filter';
import { isFinal, isRunning } from '@/lib/order-workflow';
import type { Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

// null = belum terbaca.
const read = async <T,>(list: Promise<T[]>, waiting: (item: T) => boolean) => (await list.catch(() => null))?.filter(waiting).length ?? null;

interface Todo { count: number; icon?: IconName; text: string; to: Href; bg: string; urgent?: boolean }

// Yang perlu diurus sekarang. Tiap baris membuka layar tempat mengerjakannya, dan warnanya warna tab yang dibuka.
export default function AdminTodo({ orders }: { orders: Order[] }) {
  const Senja = usePalette();
  const on = usePartSeen();
  const { info } = useCafe();
  const { allProducts } = useProducts();
  const [cafe, setCafe] = useState<{ complaints: number | null; reservations: number | null } | null>(null);
  // orders berganti tiap halaman dibuka dan tiap ditarik, jadi dua daftar ini ikut dibaca ulang.
  useEffect(() => {
    let alive = true;
    Promise.all([
      read(fetchComplaints(), (c) => c.status === 'open'),
      read(fetchReservations(), (r) => r.status === 'pending' && new Date(r.starts_at).getTime() > Date.now()),
    ]).then(([complaints, reservations]) => { if (alive) setCafe({ complaints, reservations }); });
    return () => { alive = false; };
  }, [orders]);

  const now = Date.now();
  const menu = allProducts.filter((p) => !p.hidden);
  const rows: Todo[] = [
    { count: info?.is_paused ? 1 : 0, icon: 'moon', text: 'Kafe sedang tutup sementara', to: routes.adminCafe, bg: Fixed.lilac },
    { count: orders.filter((o) => o.status === 'new' && isRunning(o, now)).length, text: 'pesanan menunggu konfirmasi', to: routes.adminPending, bg: Fixed.orange, urgent: true },
    { count: cafe?.complaints ?? 0, text: 'laporan pelanggan belum dibalas', to: routes.adminCafe, bg: Fixed.lilac },
    { count: cafe?.reservations ?? 0, text: 'reservasi menunggu jawaban', to: routes.adminCafe, bg: Fixed.lilac },
    { count: orders.filter((o) => !isFinal(o.status) && !isRunning(o, now)).length, text: 'pesanan lama belum ditutup', to: routes.admin, bg: Fixed.orange },
    { count: menu.filter((p) => stockLevel(p) === 'habis').length, text: 'menu habis', to: routes.adminMenu, bg: Fixed.pink },
    { count: menu.filter((p) => stockLevel(p) === 'menipis').length, text: `menu tinggal ${LOW_STOCK} atau kurang`, to: routes.adminMenu, bg: Fixed.pink },
  ];
  const todo = rows.filter((r) => r.count > 0);
  const unread = [cafe?.complaints === null && 'laporan', cafe?.reservations === null && 'reservasi'].filter(Boolean).join(' dan ');

  return (
    <Section title="Perlu diurus">
      {todo.map((r, i) => (
        <Animated.View key={r.text} layout={layoutShift} entering={fadeIn} exiting={fadeOut}>
          <Brutal style={styles.gap} innerStyle={styles.row} label={r.icon ? r.text : `${r.count} ${r.text}`} onPress={() => router.navigate(r.to)}>
            <View style={[styles.count, { backgroundColor: r.bg, borderColor: Senja.ink }]}>
              <PopIn on={on} order={Math.min(i, 4) / 2}>
                <Pulse on={!!r.urgent}>
                  {r.icon ? <Ionicons name={r.icon} size={24} color={Fixed.ink} /> : <Bump on={r.count}><Text raw style={styles.number} maxFontSizeMultiplier={1.2}>{r.count}</Text></Bump>}
                </Pulse>
              </PopIn>
            </View>
            <Strong style={styles.text}>{r.text}</Strong>
            <Ionicons name="chevron-forward" size={20} color={Senja.ink} style={styles.arrow} />
          </Brutal>
        </Animated.View>
      ))}
      {todo.length === 0 && !cafe && <View accessible accessibilityLabel="Memuat yang perlu diurus"><Skeleton style={styles.wait} /></View>}
      {todo.length === 0 && cafe && !unread && (
        <Brutal innerStyle={styles.row}>
          <View style={[styles.count, { backgroundColor: Fixed.yellow, borderColor: Senja.ink }]}><PopIn on={on}><Ionicons name="checkmark" size={26} color={Fixed.ink} /></PopIn></View>
          <Strong style={styles.text}>Semua beres. Tidak ada yang menunggu.</Strong>
        </Brutal>
      )}
      {!!unread && <Muted>{`Belum terbaca: ${unread}. Tarik halaman ke bawah untuk mencoba lagi.`}</Muted>}
    </Section>
  );
}

// Pesanan baru: pelanggannya sedang menunggu, jadi angkanya berdenyut pelan sampai dikonfirmasi.
function Pulse({ on, children }: { on: boolean; children: React.ReactNode }) {
  const size = useSharedValue(1);
  useEffect(() => {
    if (!on) return;
    size.value = withRepeat(withTiming(1.16, { duration: 700, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
    return () => cancelAnimation(size);
  }, [on, size]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  gap: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'stretch', minHeight: 56 },
  count: { width: 58, alignItems: 'center', justifyContent: 'center', borderRightWidth: 3 },
  number: { fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  text: { flex: 1, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  arrow: { alignSelf: 'center', marginRight: 12 },
  wait: { height: 60 },
});
