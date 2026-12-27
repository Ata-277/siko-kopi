import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { AuthTabs } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import NumberWheels from '@/components/number-wheels';
import { Text } from '@/components/text';
import { Muted } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { ThemeScope, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import type { Sales } from '@/lib/summary';

export type Range = 'today' | 'week';
const RANGES: Range[] = ['today', 'week'];

// Mesin kasir: omzet di layarnya, isi harinya di laci yang keluar sekali saat halaman dibuka.
// Kuning = uang, sama seperti tab Ringkasan. Data dibatasi RLS: hanya pesanan cabang yang dikelola.
export default function AdminSummary({ sales, range, onRange }: { sales: Sales; range: Range; onRange: (range: Range) => void }) {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const revenue = formatRupiah(sales.revenue);
  // Angka sebesar mungkin yang masih muat di layar mesin (dipotong tepi halaman, mesin, dan layarnya: 92).
  const size = Math.min(44, Math.floor((Math.min(width, 560) - 92) / (revenue.length * 0.62)));
  return (
    <View>
      <View style={styles.body}>
        <Brutal bg={Fixed.yellow} radius={14} innerStyle={styles.machine}>
          <View style={styles.top}>
            <Text style={styles.label}>Omzet</Text>
            <View style={styles.keys}>
              <ThemeScope mode="light"><AuthTabs small labels={['Hari ini', '7 hari']} index={RANGES.indexOf(range)} onChange={(i) => onRange(RANGES[i])} /></ThemeScope>
            </View>
          </View>
          <View style={styles.screen} accessibilityLiveRegion="polite">
            <NumberWheels text={revenue} size={size} color={Fixed.yellow} label={`Omzet ${revenue}`} />
          </View>
          <Text style={styles.average}>{sales.completed ? `Rata-rata ${formatRupiah(sales.average)} per pesanan` : 'Terisi setelah ada pesanan yang selesai'}</Text>
        </Brutal>
      </View>
      <Drawer sales={sales} />
      <Muted style={styles.note}>Ini omzet, bukan untung bersih. Modal tiap menu belum dihitung.</Muted>
    </View>
  );
}

function Drawer({ sales }: { sales: Sales }) {
  const styles = useStyles(makeStyles);
  const out = useSharedValue(0);
  // Laci berat: keluar cepat, mentok, lalu mundur sedikit.
  useEffect(() => {
    out.value = withDelay(260, withSpring(1, { damping: 19, stiffness: 170, mass: 1, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [out]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: `${(out.value - 1) * 100}%` }] }));
  return (
    <View style={styles.slot}>
      <Animated.View style={slide}>
        <Brutal style={styles.drawer} radius={10}>
          <View style={styles.row}>
            <Count value={sales.completed} label="Selesai" />
            <Count value={sales.active} label="Berjalan" divided />
            <Count value={sales.stopped} label="Batal" spoken="Batal atau ditolak" divided />
          </View>
          <Money label="Belum dibayar" value={sales.unpaid} owed={sales.unpaid > 0} />
          {sales.tips > 0 && <Money label="Tip barista, di luar omzet" value={sales.tips} />}
          <View style={styles.front}><View style={styles.handle} /></View>
        </Brutal>
      </Animated.View>
    </View>
  );
}

function Count({ value, label, spoken = label, divided }: { value: number; label: string; spoken?: string; divided?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.count, divided && styles.divided]} accessible accessibilityLabel={`${spoken}: ${value} pesanan`}>
      <Bump on={value} style={styles.start}><Text raw style={[styles.number, value === 0 && styles.zero]}>{value}</Text></Bump>
      <Text style={styles.countLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// owed = uang yang masih harus ditagih: kertasnya menyala.
function Money({ label, value, owed }: { label: string; value: number; owed?: boolean }) {
  const styles = useStyles(makeStyles);
  const ink = owed && { color: Fixed.ink };
  return (
    <View style={[styles.money, owed && styles.owed]} accessible accessibilityLabel={`${label}: ${formatRupiah(value)}`}>
      <Text style={[styles.moneyLabel, ink]}>{label}</Text>
      <Bump on={value}><Text raw style={[styles.moneyValue, ink]}>{formatRupiah(value)}</Text></Bump>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  // Di atas laci, supaya laci keluar dari baliknya.
  body: { zIndex: 1 },
  machine: { padding: 12, paddingBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4, color: Fixed.ink },
  keys: { width: 172 },
  screen: { justifyContent: 'center', minHeight: 70, marginTop: 10, paddingHorizontal: 14, borderRadius: 8, backgroundColor: Fixed.ink, overflow: 'hidden' },
  average: { marginTop: 10, fontSize: 14, lineHeight: 20, fontWeight: '800', color: Fixed.ink },
  slot: { marginTop: -14, paddingBottom: 10, marginBottom: -4, overflow: 'hidden' },
  drawer: { marginLeft: 12, marginRight: 16 },
  row: { flexDirection: 'row', paddingTop: 18 },
  count: { flex: 1, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12 },
  divided: { borderLeftWidth: 2, borderColor: Senja.faint },
  start: { alignSelf: 'flex-start' },
  number: { fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.6, color: Senja.title },
  zero: { color: Senja.inkSoft },
  countLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: Senja.inkSoft },
  money: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 2, borderColor: Senja.faint },
  owed: { backgroundColor: Fixed.pink, borderColor: Senja.ink },
  moneyLabel: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '800', color: Senja.ink },
  moneyValue: { fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  front: { height: 28, alignItems: 'center', justifyContent: 'center', borderTopWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.yellow },
  handle: { width: 72, height: 8, borderRadius: 4, backgroundColor: Fixed.ink },
  note: { marginTop: 4 },
});
