import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import Fold from '@/components/fold';
import { Text } from '@/components/text';
import { Btn, Muted, Section } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { usePartSeen } from '@/hooks/use-seen';
import type { ClosedShift } from '@/lib/admin-api';
import { gapText, shiftGap } from '@/lib/back-office';
import { clockWib, pastDay } from '@/lib/cafe-time';

const PAGE = 8;
const CHART = 14;
const HALF = 34;
const gapColor = (gap: number) => (gap === 0 ? STAGE.ready : gap < 0 ? Fixed.pink : Fixed.yellow);

// Khusus owner. list urut dari yang terbaru.
export default function ShiftRecap({ list }: { list: ClosedShift[] }) {
  const Senja = usePalette();
  const [shown, setShown] = useState(PAGE);
  const closed = list.filter((s) => s.closed_at);
  return (
    <Section title="Shift yang sudah ditutup">
      {closed.length === 0 && <Brutal innerStyle={{ padding: 14 }}><Muted>Belum ada shift yang ditutup. Selisih kasnya muncul di sini.</Muted></Brutal>}
      {closed.length > 2 && <GapChart list={closed.slice(0, CHART).reverse()} />}
      {closed.slice(0, shown).map((s) => <Recap key={s.id} s={s} />)}
      {closed.length > shown && <Btn title={`Lihat ${Math.min(PAGE, closed.length - shown)} shift lagi`} small bg={Senja.field} onPress={() => setShown(shown + PAGE)} />}
    </Section>
  );
}

// Selisih kas tiap shift dari garis tengah: turun = kurang, naik = lebih, titik di garis = pas.
function GapChart({ list }: { list: ClosedShift[] }) {
  const styles = useStyles(makeStyles);
  const gaps = list.map((s) => shiftGap(s) ?? 0);
  const short = gaps.filter((g) => g < 0);
  const max = Math.max(1, ...gaps.map(Math.abs));
  const head = short.length ? `${short.length} dari ${gaps.length} shift terakhir kurang` : `${gaps.length} shift terakhir tidak ada yang kurang`;
  const note = short.length ? `Paling banyak kurang ${formatRupiah(-Math.min(...short))} dalam satu shift.` : 'Uang fisiknya selalu cukup.';
  return (
    <Brutal style={{ marginBottom: 14 }} innerStyle={styles.chart}>
      <Text style={styles.chartHead}>{head}</Text>
      <Muted>{note}</Muted>
      <View style={styles.plot} accessible accessibilityRole="image" accessibilityLabel={`Selisih kas ${gaps.length} shift terakhir. ${head}.`}>
        <View style={styles.zero} />
        {gaps.map((g, i) => <GapBar key={list[i].id} size={g / max} order={i} />)}
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: Fixed.yellow }]} /><Text style={styles.legendText}>Lebih</Text></View>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: STAGE.ready }]} /><Text style={styles.legendText}>Pas</Text></View>
        <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: Fixed.pink }]} /><Text style={styles.legendText}>Kurang</Text></View>
        <Text style={[styles.legendText, styles.newest]}>Terbaru di kanan</Text>
      </View>
    </Brutal>
  );
}

function GapBar({ size, order }: { size: number; order: number }) {
  const styles = useStyles(makeStyles);
  const on = usePartSeen();
  const grow = useSharedValue(0);
  useEffect(() => {
    if (on) grow.value = withDelay(80 + order * 28, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [on, order, grow]);
  const rise = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  const height = Math.max(7, Math.abs(size) * (HALF - 2));
  return (
    <View style={styles.column}>
      {size === 0 ? (
        <Animated.View style={[styles.dot, rise]} />
      ) : (
        <Animated.View style={[styles.bar, { height, backgroundColor: gapColor(size) }, size > 0 ? { bottom: HALF, transformOrigin: 'bottom', borderTopLeftRadius: 4, borderTopRightRadius: 4 } : { top: HALF, transformOrigin: 'top', borderBottomLeftRadius: 4, borderBottomRightRadius: 4 }, rise]} />
      )}
    </View>
  );
}

function Recap({ s }: { s: ClosedShift }) {
  const styles = useStyles(makeStyles);
  const gap = shiftGap(s) ?? 0;
  const day = pastDay(new Date(s.opened_at).getTime(), Date.now());
  const by = s.opened_name === s.closed_name ? s.opened_name : `${s.opened_name}, lalu ${s.closed_name}`;
  return (
    <Brutal style={styles.recap}>
      <View style={[styles.gap, { backgroundColor: gapColor(gap) }]}>
        <Text style={styles.gapText}>{gapText(gap)}</Text>
        <Text raw style={styles.by} numberOfLines={1}>{by}</Text>
      </View>
      <View style={styles.body}>
        {s.note && <Text raw style={styles.note}>{`“${s.note}”`}</Text>}
        <Fold title={`${day}, ${clockWib(s.opened_at)}–${clockWib(s.closed_at ?? s.opened_at)}`} style={{ borderTopWidth: 0 }}>
          <Sum label="Modal awal" value={formatRupiah(s.opening_cash)} />
          <Sum label={`Penjualan, ${s.done_count} pesanan`} value={`+ ${formatRupiah(s.sales ?? 0)}`} />
          <Sum label="Dibayar nontunai" value={`− ${formatRupiah(s.non_cash ?? 0)}`} />
          <Sum strong label="Seharusnya di laci" value={formatRupiah(s.expected_cash ?? 0)} />
          <Sum strong label="Uang fisik" value={formatRupiah(s.closing_cash ?? 0)} />
          <Muted style={{ marginTop: 10 }}>{`Penjualan sudah termasuk tip ${formatRupiah(s.tips ?? 0)} dan dikurangi potongan harga ${formatRupiah(s.discounts ?? 0)}. ${s.stopped_count ? `${s.stopped_count} pesanan batal atau ditolak.` : 'Tidak ada pesanan yang batal.'}`}</Muted>
        </Fold>
      </View>
    </Brutal>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.sum, strong && styles.total]}>
      <Text style={[styles.sumLabel, strong && styles.bold]}>{label}</Text>
      <Text raw style={[styles.sumValue, strong && styles.bold]}>{value}</Text>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  chart: { padding: 14 },
  chartHead: { fontSize: 17, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  plot: { flexDirection: 'row', height: HALF * 2, marginTop: 10 },
  zero: { position: 'absolute', left: 0, right: 0, top: HALF - 1, height: 2, backgroundColor: Senja.ink },
  column: { flex: 1, alignItems: 'center' },
  bar: { position: 'absolute', width: 14, borderWidth: 2, borderColor: Senja.ink },
  dot: { position: 'absolute', top: HALF - 6, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: Senja.ink, backgroundColor: STAGE.ready },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 2, borderColor: Senja.ink },
  legendText: { fontSize: 12, lineHeight: 17, fontWeight: '800', color: Senja.inkSoft },
  newest: { flexGrow: 1, textAlign: 'right', fontWeight: '600' },
  recap: { marginBottom: 14 },
  gap: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 14, paddingVertical: 4, borderBottomWidth: 3, borderColor: Senja.ink },
  gapText: { fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4, color: Fixed.ink },
  by: { flex: 1, textAlign: 'right', fontSize: 14, lineHeight: 19, fontWeight: '800', color: Fixed.ink },
  body: { paddingHorizontal: 14 },
  note: { marginTop: 10, fontSize: 15, lineHeight: 21, fontWeight: '700', color: Senja.ink },
  sum: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 3 },
  total: { marginTop: 5, paddingTop: 8, borderTopWidth: 2, borderColor: Senja.faint },
  sumLabel: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  sumValue: { fontSize: 14, lineHeight: 20, fontWeight: '800', fontVariant: ['tabular-nums'], color: Senja.ink },
  bold: { fontSize: 15, fontWeight: '900' },
});
