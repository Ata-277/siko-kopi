import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';
import { STAMPS } from '@/lib/rewards';

// Cap tangan tidak pernah lurus dan tidak pernah tepat di tengah.
const HAND = [
  { tilt: -9, x: 1, y: -2 }, { tilt: 6, x: -2, y: 1 }, { tilt: -4, x: 2, y: 2 },
  { tilt: 11, x: -1, y: -1 }, { tilt: -7, x: 2, y: 1 }, { tilt: 4, x: -2, y: -2 },
  { tilt: -12, x: 0, y: 2 }, { tilt: 8, x: 2, y: -1 }, { tilt: -3, x: -1, y: 1 },
];
// Jeda antar cap: cukup lama supaya tiap ketukan terasa sendiri.
const STAMP_GAP = 260;
const STAMP_START = 350;
export const stampDelay = (order: number) => STAMP_START + order * STAMP_GAP;

interface StampCardProps {
  stamps: number;
  // Stempel terakhir yang belum pernah dilihat: hanya ini yang dicap di depan pelanggan.
  fresh?: number;
  title: string;
  note: string;
  loading?: boolean;
  children?: React.ReactNode;
}

// Kartu stempel kertas. Sembilan kotak untuk cap barista, kotak ke-10 gelas hadiah yang terisi sedikit demi sedikit.
// Selalu kertas terang, jadi tidak ikut tema.
export default function StampCard({ stamps, fresh = 0, title, note, loading, children }: StampCardProps) {
  const t = useT();
  const old = stamps - fresh;
  return (
    <View style={styles.card} aria-busy={loading}>
      {loading ? (
        <Pulse />
      ) : (
        <>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.note}>{note}</Text>
        </>
      )}
      <View style={styles.board} accessible accessibilityLabel={loading ? t('Memuat stempelmu') : t(`${stamps} dari ${STAMPS} stempel`)}>
        <View style={styles.grid}>
          {[0, 3, 6].map((row) => (
            <View key={row} style={styles.row}>
              {[row, row + 1, row + 2].map((i) => (
                <View key={i} style={styles.slot}>
                  {!loading && <Text raw style={styles.number}>{i + 1}</Text>}
                  {i < stamps && <Mark hand={HAND[i]} order={i < old ? null : i - old} />}
                </View>
              ))}
            </View>
          ))}
        </View>
        <View style={styles.prize}>
          <Glass from={old / STAMPS} to={stamps / STAMPS} order={fresh} />
          <Text style={styles.free}>Gratis 1</Text>
          {stamps === STAMPS && (
            <View style={styles.won} pointerEvents="none"><Mark hand={{ tilt: 10, x: 0, y: 0 }} order={fresh > 0 ? fresh - 1 : null} /></View>
          )}
        </View>
      </View>
      {children}
    </View>
  );
}

// order null = sudah lama ada di kartu, langsung tampil.
function Mark({ hand, order }: { hand: { tilt: number; x: number; y: number }; order: number | null }) {
  const press = useSharedValue(order === null ? 1 : 0);
  useEffect(() => {
    if (order !== null) press.value = withDelay(stampDelay(order), withSpring(1, Motion.springSoft));
  }, [press, order]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, press.value * 3),
    transform: [{ translateX: hand.x }, { translateY: hand.y }, { rotate: `${hand.tilt}deg` }, { scale: 1.7 - press.value * 0.7 }],
  }));
  return <Animated.View style={[styles.mark, style]}><Ionicons name="cafe" size={24} color={Fixed.ink} /></Animated.View>;
}

function Glass({ from, to, order }: { from: number; to: number; order: number }) {
  const level = useSharedValue(from);
  useEffect(() => {
    // Naik setelah cap terakhir mendarat.
    level.value = withDelay(order > 0 ? stampDelay(order) : 0, withTiming(to, { duration: 500, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }));
  }, [level, to, order]);
  // Kartu penuh: gelas hadiahnya bergoyang sekali setelah terisi.
  const sway = useSharedValue(0);
  useEffect(() => {
    if (to < 1) return;
    const leg = (deg: number) => withTiming(deg, { duration: 130, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
    sway.value = withDelay((order > 0 ? stampDelay(order) : 0) + 500, withSequence(leg(-9), leg(8), leg(-5), leg(3), leg(0)), Motion.reduceMotion);
  }, [sway, to, order]);
  const cheer = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.value}deg` }] }));
  const coffee = useAnimatedStyle(() => ({ height: `${level.value * 88}%` }));
  return (
    <Animated.View style={[styles.glassBox, cheer]}>
      <View style={styles.handle} />
      <View style={styles.glass}>
        <Animated.View style={[styles.coffee, coffee]}><View style={styles.foam} /></Animated.View>
      </View>
    </Animated.View>
  );
}

// Pengganti tulisan selama data dimuat; kotak stempelnya sudah di tempat, jadi halaman tidak melompat.
function Pulse() {
  const dim = useSharedValue(1);
  useEffect(() => {
    dim.value = withRepeat(withTiming(0.45, { duration: 700, easing: Motion.easeInOut }), -1, true, undefined, Motion.reduceMotion);
  }, [dim]);
  const style = useAnimatedStyle(() => ({ opacity: dim.value }));
  return (
    <Animated.View style={style}>
      <View style={[styles.bar, { width: '72%', height: 24, marginVertical: 4 }]} />
      <View style={[styles.bar, { width: '88%', height: 12, marginVertical: 6 }]} />
    </Animated.View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 14, backgroundColor: Fixed.field, ...outline },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  note: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Fixed.inkSoft },
  bar: { borderRadius: 6, backgroundColor: 'rgba(30, 16, 36, 0.16)' },
  board: { flexDirection: 'row', gap: 12, marginTop: 14, maxWidth: 350 },
  grid: { flex: 1.75, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, aspectRatio: 1, borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 16, fontWeight: '800', color: Fixed.inkSoft },
  mark: { position: 'absolute', top: -3, left: -3, right: -3, bottom: -3, borderRadius: 999, backgroundColor: Fixed.orange, alignItems: 'center', justifyContent: 'center', ...outline },
  prize: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingTop: 14, paddingBottom: 10, borderRadius: 10, backgroundColor: Fixed.yellow, ...outline },
  free: { fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: -0.2, color: Fixed.ink },
  won: { position: 'absolute', top: -12, right: -10, width: 50, height: 50 },
  glassBox: { flex: 1, width: 66, marginBottom: 8, paddingRight: 14 },
  glass: { flex: 1, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 5, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: Fixed.field, ...outline },
  handle: { position: 'absolute', right: 0, top: '24%', width: 26, height: '44%', borderRadius: 13, ...outline, borderWidth: 4 },
  coffee: { backgroundColor: '#7A4426', overflow: 'hidden' },
  foam: { height: 5, backgroundColor: '#D9A273' },
});
