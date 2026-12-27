import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { OrderSteps } from '@/components/home-status';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';
import { ThemeScope } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { dateTimeWib } from '@/lib/cafe-time';
import { FULFILLMENT_LABEL, statusLabel } from '@/lib/order-workflow';
import type { Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

const TOOTH = 14;
// Cukup untuk layar terlebar; sisanya terpotong.
const TEETH = Array.from({ length: 60 }, (_, i) => i);
const MAX_LINES = 4;

// Rel di bar tempat struk pesanan dijepit. Lebih dari satu pesanan: struknya digeser.
export default function TicketRail({ orders, children }: { orders: Order[]; children?: React.ReactNode }) {
  const [width, setWidth] = useState(0);
  // Struk berikutnya mengintip, supaya jelas masih ada yang lain.
  const ticket = width - (orders.length > 1 ? 68 : 32);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {orders.length === 0 ? (
        <View style={styles.empty}>{children}</View>
      ) : (
        width > 0 && (
          <ScrollView horizontal scrollEnabled={orders.length > 1} showsHorizontalScrollIndicator={false} snapToInterval={ticket + 16} decelerationRate="fast" contentContainerStyle={styles.tickets}>
            {orders.map((o, i) => <Ticket key={o.id} order={o} width={ticket} index={i} />)}
          </ScrollView>
        )
      )}
      <View style={styles.rail} pointerEvents="none"><View style={styles.shine} /></View>
    </View>
  );
}

// Selembar kertas dengan tepi sobekan. Dijepit ke rel: jatuh dari atas, berayun sekali, lalu diam. still = tergeletak, tidak jatuh.
export function Paper({ index = 0, still, style, children }: { index?: number; still?: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const drop = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) drop.value = withDelay(80 + index * Motion.stagger, withSpring(1, { damping: 8, stiffness: 110, mass: 0.9, reduceMotion: Motion.reduceMotion }));
  }, [drop, index, still]);
  const hang = useAnimatedStyle(() => ({ transform: [{ translateY: (drop.value - 1) * 70 }, { rotate: `${(drop.value - 1) * 5}deg` }] }));
  return (
    <Animated.View style={[{ transformOrigin: 'top' }, style, hang]}>
      <View style={styles.paper}>{children}</View>
      <View style={styles.torn}>{TEETH.map((i) => <View key={i} style={[styles.tooth, { left: i * TOOTH + 2 }]} />)}</View>
    </Animated.View>
  );
}

// Struk selalu kertas terang, jadi tidak ikut tema.
function Ticket({ order, width, index }: { order: Order; width: number; index: number }) {
  const t = useT();
  const label = statusLabel(order.status, order.fulfillment);
  const items = order.items ?? [];
  const more = items.length - MAX_LINES;
  return (
    <ThemeScope mode="light">
      <Pressable onPress={() => router.push(routes.order(order.code))} accessibilityRole="button" accessibilityLabel={t(`Lacak pesanan ${order.code}, ${label}`)} style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <Paper index={index} style={{ width }}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.small}>{order.queue_no ? 'Antrean' : 'Kode'}</Text>
              <Text raw style={[styles.number, !order.queue_no && styles.code]} numberOfLines={1} adjustsFontSizeToFit>{order.queue_no ?? order.code}</Text>
            </View>
            <Stamp text={label} />
          </View>
          <OrderSteps order={order} />
          <View style={styles.dash}><View style={styles.dashBox} /></View>
          {items.slice(0, MAX_LINES).map((it) => (
            <View key={it.id} style={styles.line}>
              <Text raw style={styles.qty}>{it.quantity}x</Text>
              <Text raw style={[styles.item, { flex: 1 }]} numberOfLines={1}>{it.product_name}</Text>
              <Text style={styles.item}>{formatRupiah(it.unit_price * it.quantity)}</Text>
            </View>
          ))}
          {items.length === 0 && <Text raw style={styles.item} numberOfLines={2}>{order.summary}</Text>}
          {more > 0 && <Text style={styles.small}>{`+${more} menu lain`}</Text>}
          <View style={styles.dash}><View style={styles.dashBox} /></View>
          <View style={styles.line}>
            <Text style={[styles.total, { flex: 1 }]}>Total</Text>
            <Text style={styles.total}>{formatRupiah(order.total)}</Text>
          </View>
          <Text style={styles.small}>
            {order.pickup_at ? `Diambil ${dateTimeWib(order.pickup_at)}` : dateTimeWib(order.created_at)} · {order.table_no ? `Meja ${order.table_no}` : FULFILLMENT_LABEL[order.fulfillment]}{order.queue_no ? ` · ${order.code}` : ''}
          </Text>
        </Paper>
      </Pressable>
    </ThemeScope>
  );
}

// Cap status. Dicap ulang tiap statusnya berubah.
function Stamp({ text }: { text: string }) {
  const press = useSharedValue(1);
  const last = useRef(text);
  useEffect(() => {
    if (last.current === text) return;
    last.current = text;
    press.value = 0;
    press.value = withSpring(1, Motion.springSoft);
  }, [text, press]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, press.value * 2), transform: [{ rotate: '-5deg' }, { scale: 1.6 - press.value * 0.6 }] }));
  return <Animated.View style={[styles.stamp, style]}><Text style={styles.stampText}>{text}</Text></Animated.View>;
}

const outline = { borderColor: Fixed.ink, borderWidth: 3 } as const;
const styles = StyleSheet.create({
  rail: { position: 'absolute', left: 0, right: 0, top: 0, height: 18, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Fixed.ink, backgroundColor: '#C9C2D6' },
  shine: { height: 3, marginTop: 2, backgroundColor: Fixed.field },
  tickets: { gap: 16, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 26 },
  empty: { paddingTop: 10, paddingHorizontal: 16 },
  paper: { paddingTop: 22, paddingHorizontal: 16, paddingBottom: 8, backgroundColor: Fixed.field, ...outline, borderBottomWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.inkSoft },
  number: { fontSize: 60, lineHeight: 64, fontWeight: '900', letterSpacing: -2, color: Fixed.ink },
  code: { fontSize: 28, lineHeight: 36, letterSpacing: -0.6 },
  stamp: { maxWidth: '54%', paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: Fixed.orange, ...outline },
  stampText: { fontSize: 16, lineHeight: 20, fontWeight: '900', textAlign: 'center', color: Fixed.ink },
  // Garis putus = tepi atas kotak yang sisanya dipotong: Android tidak menggambar garis putus di satu sisi saja.
  dash: { height: 2, marginVertical: 12, overflow: 'hidden' },
  dashBox: { height: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  qty: { minWidth: 24, fontSize: 15, lineHeight: 21, fontWeight: '900', color: Fixed.ink },
  item: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: Fixed.ink },
  total: { fontSize: 18, lineHeight: 24, fontWeight: '900', color: Fixed.ink },
  torn: { height: 10, overflow: 'hidden' },
  tooth: { position: 'absolute', top: -5, width: 10, height: 10, backgroundColor: Fixed.field, transform: [{ rotate: '45deg' }], ...outline, borderWidth: 2.5 },
});
