import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import { Text } from '@/components/text';
import { staggerIn } from '@/constants/motion';
import { Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { FULFILLMENT_LABEL, statusLabel } from '@/lib/order-workflow';
import type { Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

const TILT = [-4, 3, -2, 5];
const part = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', ...options });

// Paku struk: pesanan lama ditusuk berurutan, yang terbaru di atas.
export default function OrderSpike({ orders, onReorder }: { orders: Order[]; onReorder: (order: Order) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  return (
    <View style={styles.wrap}>
      <View style={styles.tip} />
      <View style={styles.pole} />
      {orders.map((o, i) => {
        // Selesai itu biasa, jadi hanya yang lain yang diberi tanda.
        const other = o.status === 'completed' ? null : statusLabel(o.status, o.fulfillment);
        const stopped = o.status === 'rejected' || o.status === 'cancelled';
        return (
          <Animated.View key={o.id} entering={staggerIn(i)} style={styles.row}>
            <View style={[styles.note, { backgroundColor: stopped ? Senja.pink : other ? Senja.lilac : Senja.yellow, transform: [{ rotate: `${TILT[i % 4]}deg` }] }]}>
              <Text raw style={styles.day}>{part(o.created_at, { day: 'numeric' })}</Text>
              <Text style={styles.month}>{part(o.created_at, { month: 'short' })}</Text>
            </View>
            {/* Area detail dan tombol bersebelahan: tombol tidak boleh bersarang di dalam tombol. */}
            <View style={styles.body}>
              <Pressable
                style={({ pressed }) => pressed && { opacity: 0.6 }}
                onPress={() => router.push(routes.order(o.code))}
                accessibilityRole="button"
                accessibilityLabel={t(`Pesanan ${o.code}, ${statusLabel(o.status, o.fulfillment)}`)}>
                <Text raw style={styles.summary} numberOfLines={2}>{o.summary}</Text>
                {other && <Text style={[styles.other, stopped && { backgroundColor: Senja.pink }]}>{other}</Text>}
              </Pressable>
              <View style={styles.foot}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.total}>{formatRupiah(o.total)}</Text>
                  <Text style={styles.meta}>{FULFILLMENT_LABEL[o.fulfillment]}</Text>
                </View>
                <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={styles.again} label={`Pesan lagi isi pesanan ${o.code}`} onPress={() => onReorder(o)}>
                  <Ionicons name="refresh" size={17} color={Senja.ink} />
                  <Text style={styles.againText}>Pesan lagi</Text>
                </Brutal>
              </View>
            </View>
          </Animated.View>
        );
      })}
      <View style={styles.base} />
    </View>
  );
}

const NOTE = 54;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  wrap: { paddingTop: 16 },
  pole: { position: 'absolute', left: NOTE / 2 - 2, top: 10, bottom: 8, width: 4, backgroundColor: Senja.ink },
  tip: { position: 'absolute', left: NOTE / 2 - 5, top: 0, width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 14, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: Senja.ink },
  base: { width: NOTE, height: 10, borderRadius: 5, backgroundColor: Senja.ink },
  row: { flexDirection: 'row', gap: 16, paddingBottom: 26 },
  note: { width: NOTE, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 3, borderColor: Senja.ink },
  day: { fontSize: 24, lineHeight: 27, fontWeight: '900', color: Senja.ink },
  month: { fontSize: 13, lineHeight: 16, fontWeight: '800', color: Senja.ink },
  body: { flex: 1 },
  summary: { fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  other: { alignSelf: 'flex-start', marginTop: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 2, borderColor: Senja.ink, overflow: 'hidden', backgroundColor: Senja.lilac, fontSize: 12, fontWeight: '900', color: Senja.ink },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  total: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: Senja.ink },
  meta: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.inkSoft },
  again: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  againText: { fontSize: 14, fontWeight: '900', color: Senja.ink },
});
