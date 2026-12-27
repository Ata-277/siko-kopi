import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { usePartSeen } from '@/hooks/use-seen';
import type { HourBar } from '@/lib/summary';

const HEIGHT = 112;
// Tinggi satu gelas yang masih bisa dibedakan mata.
const CROWDED = 6;
const clock = (h: number) => `${String(h).padStart(2, '0')}.00`;
const detail = (b: HourBar) => (b.count ? `${b.count} pesanan, ${formatRupiah(b.total)}` : 'Tidak ada pesanan');

// Tumpukan gelas: satu gelas = satu pesanan. Oranye = tab Pesanan.
// Jari digeser di atas grafik untuk membaca jam lain; menggulir halaman ke atas/bawah tetap bisa.
export default function HourChart({ bars }: { bars: HourBar[] }) {
  const styles = useStyles(makeStyles);
  const on = usePartSeen();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const peak = bars.reduce((a, b) => (b.count > a.count ? b : a));
  const empty = peak.count === 0;
  const now = bars.find((b) => b.hour === picked) ?? peak;
  const cup = empty ? 0 : Math.min(18, HEIGHT / peak.count);

  const pick = (hour: number) => {
    if (hour === picked) return;
    setPicked(hour);
    Haptics.selectionAsync().catch(() => {});
  };
  const touch = (e: GestureResponderEvent) => {
    const i = Math.floor((e.nativeEvent.locationX / width) * bars.length);
    if (width > 0) pick(bars[Math.min(bars.length - 1, Math.max(0, i))].hour);
  };
  const step = (by: number) => pick(Math.min(bars[bars.length - 1].hour, Math.max(bars[0].hour, now.hour + by)));

  return (
    <Brutal innerStyle={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.time}>{empty ? 'Belum ada pesanan' : `Jam ${clock(now.hour)}`}</Text>
          <Text style={styles.detail}>{empty ? 'Gelasnya bertumpuk tiap ada pesanan masuk.' : detail(now)}</Text>
        </View>
        {!empty && now === peak && <PopIn on style={styles.tag}><Text style={styles.tagText}>Paling ramai</Text></PopIn>}
      </View>
      <View
        style={[styles.plot, empty && styles.plotEmpty]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !empty}
        onResponderGrant={touch}
        onResponderMove={touch}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Pesanan per jam"
        accessibilityValue={{ text: empty ? 'Belum ada pesanan' : `Jam ${clock(now.hour)}: ${detail(now)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        {bars.map((b, i) => <Stack key={b.hour} bar={b} cup={cup} order={i} on={on} picked={b.hour === picked} marked={b === now} />)}
      </View>
      <View style={styles.axis}>
        {bars.map((b) => (
          <View key={b.hour} style={styles.tick}>
            {b.hour % 3 === 0 && <Text raw style={[styles.hour, b.hour === picked && styles.hourPicked]} numberOfLines={1}>{String(b.hour).padStart(2, '0')}</Text>}
          </View>
        ))}
      </View>
      {!empty && <Text style={styles.hint}>{`${cup >= CROWDED ? 'Satu gelas = satu pesanan. ' : ''}Geser jari di grafik untuk lihat jam lain.`}</Text>}
    </Brutal>
  );
}

function Stack({ bar, cup, order, on, picked, marked }: { bar: HourBar; cup: number; order: number; on: boolean; picked: boolean; marked: boolean }) {
  const styles = useStyles(makeStyles);
  const grow = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (on) grow.value = withDelay(80 + order * 28, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [on, order, grow]);
  useEffect(() => {
    glow.value = withTiming(picked ? 1 : 0, { duration: Motion.duration.press, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [picked, glow]);
  const rise = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  const color = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(glow.value, [0, 1], [Fixed.orange, Fixed.yellow]) }));
  const value = useAnimatedStyle(() => ({ opacity: Math.min(1, grow.value) }));
  return (
    <View style={styles.column} pointerEvents="none">
      {marked && bar.count > 0 && <Animated.View style={value}><Text raw style={styles.value}>{bar.count}</Text></Animated.View>}
      {bar.count > 0 && (
        <Animated.View style={[styles.stack, { height: Math.max(6, bar.count * cup) }, rise]}>
          <Animated.View style={[styles.cups, color]} />
          {/* Bibir gelas. Kalau terlalu rapat untuk dibedakan, tumpukannya jadi batang polos. */}
          {(cup >= CROWDED ? Array.from({ length: bar.count }, (_, i) => i) : [0]).map((i) => <View key={i} style={[styles.rim, { top: i * cup }]} />)}
        </Animated.View>
      )}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  card: { padding: 14 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  time: { fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Senja.ink },
  detail: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: Senja.inkSoft },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, backgroundColor: Fixed.orange },
  tagText: { fontSize: 12, lineHeight: 17, fontWeight: '900', color: Fixed.ink },
  hint: { marginTop: 8, fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.inkSoft },
  plot: { userSelect: 'none', flexDirection: 'row', alignItems: 'flex-end', height: HEIGHT + 30, marginTop: 6, borderBottomWidth: 3, borderColor: Senja.ink },
  plotEmpty: { height: 44 },
  column: { flex: 1, alignItems: 'center' },
  stack: { width: 12, transformOrigin: 'bottom' },
  cups: { flex: 1, borderWidth: 2, borderBottomWidth: 0, borderColor: Senja.ink },
  rim: { position: 'absolute', left: -1.5, right: -1.5, height: 3, borderRadius: 1.5, backgroundColor: Senja.ink },
  value: { width: 30, marginBottom: 3, textAlign: 'center', fontSize: 14, lineHeight: 18, fontWeight: '900', color: Senja.title },
  axis: { flexDirection: 'row', marginTop: 5 },
  // Label jam lebih lebar dari kolomnya, jadi dipusatkan dan boleh melewati batas.
  tick: { flex: 1, alignItems: 'center', overflow: 'visible' },
  hour: { width: 28, textAlign: 'center', fontSize: 12, lineHeight: 16, fontWeight: '800', color: Senja.inkSoft },
  hourPicked: { color: Senja.title },
});
