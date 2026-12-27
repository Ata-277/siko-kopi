import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import NumberWheels from '@/components/number-wheels';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import type { OpenShift } from '@/lib/admin-api';
import { clockWib, dayLabel } from '@/lib/cafe-time';

const CARD = 138;

export interface PunchOut { at: string; name: string }

// Mesin absen: jamnya berjalan, dan kartunya keluar dari celah. Buka shift = cap Masuk, tutup shift = cap Keluar.
export default function PunchClock({ shift, out, now }: { shift: OpenShift | null; out: PunchOut | null; now: number }) {
  const styles = useStyles(makeStyles);
  const key = `${shift?.id ?? 'kosong'}${out ? '-keluar' : ''}`;
  const [shown, setShown] = useState({ key, shift, out });
  const same = shown.key === key;
  // 1 = kartunya masih di dalam mesin.
  const inside = useSharedValue(1);
  useEffect(() => {
    if (same) return;
    inside.value = withTiming(1, { duration: Motion.duration.tab, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }, () => {
      'worklet';
      scheduleOnRN(setShown, { key, shift, out });
    });
  }, [same, key, shift, out, inside]);
  useEffect(() => {
    inside.value = withDelay(180, withSpring(0, { damping: 15, stiffness: 150, mass: 1, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [shown.key, inside]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: -inside.value * CARD }] }));
  const card = same ? { shift, out } : shown;
  return (
    <View>
      <View style={styles.machine}>
        <View style={styles.screen}>
          <NumberWheels text={clockWib(now)} size={46} color={STAGE.ready} label={`Sekarang jam ${clockWib(now)}`} />
        </View>
        <View style={styles.slot} />
      </View>
      <View style={styles.window}>
        <Animated.View style={[styles.card, slide]}>
          <Text style={styles.head}>{card.shift ? `Kartu shift, ${dayLabel(new Date(card.shift.opened_at).getTime(), now).toLowerCase()}` : 'Kartu shift kosong'}</Text>
          <View style={styles.columns}>
            <Punch key={`masuk${shown.key}`} title="Masuk" at={card.shift?.opened_at} name={card.shift?.opened_name} color={Fixed.purple} />
            <View style={styles.divider} />
            <Punch key={`keluar${shown.key}`} title="Keluar" at={card.out?.at} name={card.out?.name} color={Fixed.danger} />
          </View>
          <Text style={styles.cash}>{card.shift ? `Modal awal ${formatRupiah(card.shift.opening_cash)}` : 'Dicap saat shift dibuka'}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

// Capnya menghantam kartu begitu kartunya keluar.
function Punch({ title, at, name, color }: { title: string; at?: string; name?: string; color: string }) {
  const styles = useStyles(makeStyles);
  const hit = useSharedValue(0);
  useEffect(() => {
    if (at) hit.value = withDelay(420, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [at, hit]);
  const stamp = useAnimatedStyle(() => ({ opacity: Math.min(1, hit.value * 2), transform: [{ rotate: '-3deg' }, { scale: 1.7 - hit.value * 0.7 }] }));
  return (
    <View style={styles.punch}>
      <Text style={styles.title}>{title}</Text>
      {at ? <Animated.View style={stamp}><Text raw style={[styles.time, { color, borderColor: color }]}>{clockWib(at)}</Text></Animated.View> : <View style={styles.blank} />}
      <Text raw style={styles.name} numberOfLines={1}>{name ?? ' '}</Text>
    </View>
  );
}

const outline = { borderWidth: 3 } as const;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  machine: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, borderRadius: 16, ...outline, borderColor: Senja.ink, backgroundColor: Fixed.yellow },
  screen: { alignItems: 'center', paddingVertical: 8, borderRadius: 10, ...outline, borderColor: Fixed.ink, backgroundColor: Fixed.purple },
  slot: { height: 12, marginTop: 14, marginHorizontal: 4, borderRadius: 6, backgroundColor: Fixed.ink },
  // Tepi atasnya tepat di celah: yang di atasnya terpotong, jadi kartunya tampak keluar dari mesin.
  window: { height: CARD + 6, marginTop: -23, marginHorizontal: 32, overflow: 'hidden' },
  card: { height: CARD, alignItems: 'center', paddingTop: 12, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, ...outline, borderTopWidth: 0, borderColor: Senja.ink, backgroundColor: Fixed.field },
  head: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Fixed.ink },
  columns: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 5, paddingHorizontal: 8 },
  divider: { width: 2, marginVertical: 2, backgroundColor: 'rgba(30, 16, 36, 0.2)' },
  punch: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  title: { fontSize: 13, lineHeight: 17, fontWeight: '800', color: Fixed.inkSoft },
  time: { marginTop: 2, paddingHorizontal: 7, fontSize: 23, lineHeight: 28, fontWeight: '900', fontVariant: ['tabular-nums'], borderWidth: 2, borderRadius: 5, overflow: 'hidden' },
  blank: { width: 70, height: 26, marginTop: 4, marginBottom: 2, borderBottomWidth: 2, borderColor: Fixed.ink },
  name: { marginTop: 2, fontSize: 13, lineHeight: 18, fontWeight: '800', color: Fixed.ink },
  cash: { marginTop: 3, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
});
