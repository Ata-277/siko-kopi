import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { ThemeScope, usePalette, useStyles } from '@/context/theme';
import { useCafe } from '@/context/cafe-context';
import { useCart } from '@/context/cart-context';
import { useDaily } from '@/hooks/use-daily';
import { dateTimeWib } from '@/lib/cafe-time';
import { isFinal, isRunning, statusLabel, stepsFor } from '@/lib/order-workflow';
import type { Order } from '@/lib/orders-api';
import { CHECKIN_DAYS } from '@/lib/rewards';
import { routes } from '@/lib/routes';

// Pesanan yang sedang berjalan. Pesanan lama yang tidak pernah ditutup tidak ikut tampil.
export function ActiveOrderCard() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { orders } = useCart();
  const now = Date.now();
  const order = orders.find((o) => isRunning(o, now));
  if (!order) return null;
  const label = statusLabel(order.status, order.fulfillment);
  return (
    <Brutal bg={Senja.cream} style={styles.block} innerStyle={styles.order} label={`Lacak pesanan ${order.code}, ${label}`} onPress={() => router.push(routes.order(order.code))}>
      <View style={styles.queue}>
        {order.queue_no ? (
          <>
            <Text style={styles.queueLabel}>Antrean</Text>
            <Text raw style={styles.queueNo} numberOfLines={1} adjustsFontSizeToFit>{order.queue_no}</Text>
          </>
        ) : (
          <Ionicons name="cafe" size={34} color={Fixed.ink} />
        )}
      </View>
      <View style={styles.orderBody}>
        <Text style={styles.orderTitle}>{label}</Text>
        <Text style={styles.text} numberOfLines={1}>
          {order.pickup_at ? `Diambil ${dateTimeWib(order.pickup_at)} · ` : ''}{order.summary}
        </Text>
        <OrderSteps order={order} />
      </View>
    </Brutal>
  );
}

// Batang tahap pesanan, di Beranda dan di struk halaman Pesanan.
export function OrderSteps({ order }: { order: Order }) {
  const styles = useStyles(makeStyles);
  const steps = stepsFor(order.fulfillment).filter((s) => !isFinal(s));
  const at = steps.indexOf(order.status);
  return <View style={styles.steps}>{steps.map((s, i) => <Step key={s} state={i < at ? 'done' : i === at ? 'now' : 'next'} />)}</View>;
}

// Tahap yang sedang berjalan berdenyut pelan selama layarnya terbuka.
function Step({ state }: { state: 'done' | 'now' | 'next' }) {
  const styles = useStyles(makeStyles);
  const glow = useSharedValue(1);
  useFocusEffect(
    useCallback(() => {
      if (state !== 'now') return;
      glow.value = withRepeat(withTiming(0.35, { duration: 900, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
      return () => {
        cancelAnimation(glow);
        glow.value = 1;
      };
    }, [glow, state]),
  );
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <View style={styles.step}>{state !== 'next' && <Animated.View style={[styles.stepFill, style]} />}</View>;
}

// Hilang setelah check-in hari ini.
export function CheckInNudge() {
  const styles = useStyles(makeStyles);
  const { daily } = useDaily();
  if (!daily || daily.checked_in) return null;
  const filled = daily.streak % CHECKIN_DAYS;
  return (
    <Brutal bg={Fixed.peach} style={styles.block} innerStyle={{ padding: 14 }} label={`Check-in hari ini, ${filled} dari ${CHECKIN_DAYS} hari`} onPress={() => router.push(routes.rewards)}>
      <ThemeScope mode="light"><CheckInBody streak={daily.streak} filled={filled} /></ThemeScope>
    </Brutal>
  );
}

function CheckInBody({ streak, filled }: { streak: number; filled: number }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  return (
    <>
      <View style={styles.checkHead}>
        <Text style={[styles.title, { flex: 1 }]}>Check-in hari ini</Text>
        <Ionicons name="chevron-forward" size={20} color={Senja.ink} />
      </View>
      <Text style={styles.text}>{streak > 0 ? `Sudah ${streak} hari berturut-turut. Jangan putus!` : '7 hari berturut-turut dapat voucher.'}</Text>
      <View style={styles.days}>
        {Array.from({ length: CHECKIN_DAYS }, (_, i) => (
          <View key={i} style={[styles.day, i < filled && { backgroundColor: Senja.orange }, i === filled && { backgroundColor: Senja.yellow, borderStyle: 'dashed' }]}>
            {(i < filled || i === CHECKIN_DAYS - 1) && <Ionicons name={i < filled ? 'checkmark' : 'gift'} size={14} color={Senja.ink} />}
          </View>
        ))}
      </View>
    </>
  );
}

export function Announcements() {
  const styles = useStyles(makeStyles);
  const { announcements } = useCafe();
  return announcements.map((a) => <AnnouncementStrip key={a.id} text={a.body} style={styles.block} />);
}

// Dipakai juga oleh admin untuk melihat pengumumannya sebelum ditayangkan.
export function AnnouncementStrip({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.notice, style]} accessibilityRole="alert">
      <Ionicons name="megaphone" size={18} color={Fixed.ink} />
      <Text raw style={styles.noticeText}>{text}</Text>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  block: { marginLeft: 16, marginRight: 20, marginTop: 16 },
  title: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  text: { marginTop: 2, fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.ink },
  order: { flexDirection: 'row' },
  queue: { width: 88, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 6, borderRightWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.yellow },
  queueLabel: { fontSize: 12, fontWeight: '800', color: Fixed.ink },
  queueNo: { fontSize: 40, lineHeight: 46, fontWeight: '900', letterSpacing: -1, color: Fixed.ink },
  orderBody: { flex: 1, padding: 14 },
  orderTitle: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  steps: { flexDirection: 'row', gap: 4, marginTop: 10 },
  step: { flex: 1, height: 12, borderRadius: 4, borderWidth: 2, borderColor: Senja.ink, overflow: 'hidden' },
  stepFill: { flex: 1, backgroundColor: Fixed.orange },
  checkHead: { flexDirection: 'row', alignItems: 'center' },
  days: { flexDirection: 'row', gap: 6, marginTop: 10 },
  day: { flex: 1, height: 26, borderRadius: 7, borderWidth: 2, borderColor: Senja.ink, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Fixed.lilac },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '800', color: Fixed.ink },
});
