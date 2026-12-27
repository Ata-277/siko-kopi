import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import Bump from '@/components/bump';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { BarGroup, BarMove, barMoves, placesOf, STATION } from '@/lib/bar-queue';

const HOP_MS = 560;
// Selalu ada di meja, walau kosong. Diantar dan Nanti hanya muncul saat ada isinya.
const ALWAYS: BarGroup[] = ['new', 'queue', 'making', 'ready'];

interface BarCounterProps {
  groups: { key: BarGroup; orders: { id: number }[] }[];
  only: BarGroup | null;
  onOnly: (key: BarGroup | null) => void;
}

// Meja bar: satu gelas per tahap, berisi jumlah pesanannya. Pesanan yang pindah tahap terlihat sebagai gelas yang melompat,
// termasuk yang dipindahkan barista lain. Gelasnya diketuk = hanya tahap itu yang tampil.
export default function BarCounter({ groups, only, onOnly }: BarCounterProps) {
  const styles = useStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const places = placesOf(groups);
  const key = JSON.stringify(places);
  const [last, setLast] = useState({ key, places });
  const [moves, setMoves] = useState<BarMove[]>([]);
  if (last.key !== key) {
    setLast({ key, places });
    const next = barMoves(last.places, places).slice(0, 4);
    setMoves((m) => [...m.filter((a) => !next.some((b) => a.id === b.id)), ...next]);
  }
  const done = useCallback((id: string) => setMoves((m) => m.filter((a) => a.id !== id)), []);

  const stations = (Object.keys(STATION) as BarGroup[]).filter((k) => ALWAYS.includes(k) || groups.some((g) => g.key === k));
  const part = width / stations.length;
  const middle = (k: BarGroup | null) => (k && stations.includes(k) ? (stations.indexOf(k) + 0.5) * part : null);
  return (
    <View style={styles.band}>
      <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.table} pointerEvents="none" />
        {stations.map((k) => (
          <Station key={k} stage={k} count={groups.find((g) => g.key === k)?.orders.length ?? 0} picked={only === k} dim={only !== null && only !== k} onPress={() => onOnly(only === k ? null : k)} />
        ))}
        {width > 0 && moves.map((m) => <Hop key={m.id} id={m.id} from={middle(m.from)} to={middle(m.to)} color={STAGE[m.to ?? m.from ?? 'new']} onDone={done} />)}
      </View>
    </View>
  );
}

function Station({ stage, count, picked, dim, onPress }: { stage: BarGroup; count: number; picked: boolean; dim: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  // Angkanya baru bertambah saat gelas yang melompat mendarat.
  const [shown, setShown] = useState(count);
  if (count < shown) setShown(count);
  useEffect(() => {
    if (count <= shown) return;
    const landed = setTimeout(() => setShown(count), HOP_MS - 60);
    return () => clearTimeout(landed);
  }, [count, shown]);
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withSpring(picked ? 1 : 0, Motion.springSoft);
  }, [picked, lift]);
  const press = useSharedValue(0);
  const cup = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value * -7 }, { scale: 1 - press.value * 0.1 }] }));
  const empty = shown === 0;
  return (
    <Pressable
      style={[styles.station, dim && styles.dim]}
      disabled={count === 0}
      onPress={onPress}
      onPressIn={() => { press.value = withSpring(1, Motion.springPress); }}
      onPressOut={() => { press.value = withSpring(0, Motion.springPress); }}
      accessibilityRole="button"
      accessibilityLabel={`${STATION[stage]}, ${count} pesanan`}
      accessibilityHint={picked ? 'Tampilkan semua tahap' : 'Tampilkan tahap ini saja'}
      accessibilityState={{ selected: picked, disabled: count === 0 }}>
      <Animated.View style={cup}>
        <Bump on={shown}>
          <Cup color={empty ? undefined : STAGE[stage]}><Text raw style={[styles.count, empty && styles.countEmpty]} maxFontSizeMultiplier={1}>{shown > 99 ? '99+' : shown}</Text></Cup>
        </Bump>
      </Animated.View>
      <Text style={[styles.label, picked && styles.labelPicked]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{STATION[stage]}</Text>
    </Pressable>
  );
}

// Tanpa warna = gelas kosong.
function Cup({ color, children }: { color?: string; children?: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const fill = color ? { backgroundColor: color } : null;
  return (
    <View style={styles.cup}>
      <View style={[styles.rim, fill]} />
      <View style={[styles.glass, fill]}>{children}</View>
    </View>
  );
}

// from null = pesanan baru, turun ke meja. to null = selesai atau batal, keluar ke kanan.
function Hop({ id, from, to, color, onDone }: { id: string; from: number | null; to: number | null; color: string; onDone: (id: string) => void }) {
  const styles = useStyles(makeStyles);
  const way = useSharedValue(0);
  useEffect(() => {
    way.value = withTiming(1, { duration: HOP_MS, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }, () => {
      'worklet';
      scheduleOnRN(onDone, id);
    });
  }, [way, id, onDone]);
  const start = from ?? to ?? 0;
  const end = to ?? start + 46;
  const fly = useAnimatedStyle(() => {
    const p = way.value;
    const up = from === null ? (1 - p) * -54 : to === null ? 0 : -Math.sin(p * Math.PI) * 26;
    return {
      opacity: from === null ? Math.min(1, p * 3) : to === null ? 1 - p : 1,
      transform: [{ translateX: interpolate(p, [0, 1], [start, end]) - CUP / 2 }, { translateY: up }, { rotate: `${Math.sin(p * Math.PI * 2) * (from === null ? 4 : 9)}deg` }],
    };
  }, [start, end, from, to]);
  return <Animated.View style={[styles.hop, fly]} pointerEvents="none"><Cup color={color} /></Animated.View>;
}

const CUP = 44;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  // Selebar layar, dan menutup isi yang lewat di bawahnya saat menempel di atas.
  band: { marginHorizontal: -16, paddingHorizontal: 10, paddingTop: 14, paddingBottom: 8, marginBottom: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  row: { flexDirection: 'row' },
  table: { position: 'absolute', left: 0, right: 0, top: 43, height: 3, borderRadius: 2, backgroundColor: Senja.ink },
  station: { flex: 1, alignItems: 'center' },
  dim: { opacity: 0.45 },
  cup: { width: CUP, height: 44, alignItems: 'center' },
  rim: { zIndex: 1, width: CUP, height: 10, borderRadius: 4, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  glass: { width: 36, height: 37, marginTop: -3, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: Senja.ink, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: Senja.cream },
  count: { fontSize: 18, lineHeight: 23, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  countEmpty: { color: Senja.inkSoft },
  label: { marginTop: 8, fontSize: 12, lineHeight: 16, fontWeight: '800', color: Senja.ink },
  labelPicked: { color: Senja.title },
  hop: { position: 'absolute', left: 0, top: 0 },
});
