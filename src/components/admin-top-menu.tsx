import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import Fold from '@/components/fold';
import { Text } from '@/components/text';
import { Muted } from '@/components/ui';
import { layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { usePartSeen } from '@/hooks/use-seen';
import type { SoldMenu } from '@/lib/summary';

const TOP = 5;

// Menu terjual, paling laku di atas. Panjang batang = jumlah terjual dibanding yang paling laku. Pink = tab Menu.
export default function AdminTopMenu({ menu }: { menu: SoldMenu[] }) {
  const styles = useStyles(makeStyles);
  if (menu.length === 0) return <Brutal innerStyle={styles.card}><Muted>Belum ada yang terjual. Daftarnya terisi setelah pesanan selesai.</Muted></Brutal>;
  const row = (m: SoldMenu, i: number) => (
    <Animated.View key={m.name} layout={layoutShift}><Row menu={m} share={m.qty / menu[0].qty} order={i} first={i === 0} /></Animated.View>
  );
  const rest = menu.slice(TOP);
  return (
    <Brutal innerStyle={[styles.card, rest.length > 0 && styles.cardFold]}>
      {menu.slice(0, TOP).map(row)}
      {rest.length > 0 && <Fold title={`${rest.length} menu lainnya`} style={styles.fold}>{rest.map((m, i) => row(m, i + 1))}</Fold>}
    </Brutal>
  );
}

function Row({ menu, share, order, first }: { menu: SoldMenu; share: number; order: number; first: boolean }) {
  const styles = useStyles(makeStyles);
  const on = usePartSeen();
  const [width, setWidth] = useState(0);
  const length = useSharedValue(0);
  useEffect(() => {
    if (on) length.value = withDelay(80 + Math.min(order, TOP) * 60, withTiming(share, { duration: 420, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [on, order, share, length]);
  // Batangnya digeser di dalam jalurnya, jadi garis tepinya tidak ikut melar. Yang paling sedikit tetap terlihat.
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: -width * (1 - Math.max(length.value, length.value > 0 ? 14 / Math.max(width, 1) : 0)) }] }), [width]);
  return (
    <View style={styles.row} accessible accessibilityLabel={`${menu.name}, ${menu.qty} terjual, ${formatRupiah(menu.total)}`}>
      <View style={styles.line}>
        <Text raw style={[styles.name, first && styles.nameFirst]} numberOfLines={1}>{menu.name}</Text>
        <Text raw style={styles.total}>{formatRupiah(menu.total)}</Text>
      </View>
      <View style={styles.line}>
        <View style={[styles.track, first && styles.trackFirst]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && <Animated.View style={[styles.bar, bar]} />}
        </View>
        <Text raw style={[styles.qty, first && styles.qtyFirst]}>{menu.qty}x</Text>
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  card: { paddingHorizontal: 14, paddingVertical: 10 },
  cardFold: { paddingBottom: 0 },
  fold: { marginTop: 8 },
  row: { paddingVertical: 7 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '800', color: Senja.ink },
  nameFirst: { fontSize: 18, lineHeight: 25, fontWeight: '900', letterSpacing: -0.2, color: Senja.title },
  total: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.inkSoft },
  track: { flex: 1, height: 14, marginTop: 3, overflow: 'hidden', borderRadius: 4 },
  trackFirst: { height: 22, borderRadius: 6 },
  bar: { flex: 1, borderWidth: 2, borderColor: Senja.ink, borderRadius: 5, backgroundColor: Fixed.pink },
  qty: { minWidth: 34, textAlign: 'right', fontSize: 14, lineHeight: 20, fontWeight: '900', color: Senja.ink },
  qtyFirst: { fontSize: 18, lineHeight: 24 },
});
