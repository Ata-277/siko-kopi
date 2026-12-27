import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';
import type { DayPhase } from '@/lib/day-phase';

const RAYS = [-72, -36, 0, 36, 72];
const SUN = 74;
const WIDTH = 134;
const HEIGHT = 146;
// Tinggi bibir gelas dari alasnya.
const RIM = 83;
const CRATERS = [
  { left: 14, top: 18, width: 15, height: 15 },
  { left: 40, top: 10, width: 9, height: 9 },
  { left: 46, top: 28, width: 12, height: 12 },
];

// Seberapa jauh matahari (atau bulan) muncul dari bibir gelas: pagi mengintip, siang tinggi, sore setengah tenggelam.
const UP: Record<DayPhase, number> = { pagi: 28, siang: 58, sore: 37, malam: 50 };

interface NameCupProps {
  name: string;
  placeholder?: string;
  scale?: number;
  phase?: DayPhase | null;
  // Matahari terbit dari gelas saat layar dibuka.
  rise?: boolean;
}

// Gelas dari logo Siko Kopi dengan stiker nama, seperti yang ditulis barista di gelas pesanan.
export default function NameCup({ name, placeholder = '', scale = 1, phase, rise }: NameCupProps) {
  const Senja = usePalette();
  const [shown, setShown] = useState(phase);
  // Jam HP baru terbaca: langsung dipakai, tanpa animasi.
  if (!shown && phase) setShown(phase);
  const night = shown === 'malam';
  const up = UP[shown ?? 'sore'];
  const sky = useSharedValue(rise ? 0 : 1);
  useEffect(() => {
    if (rise) sky.value = withDelay(120, withSpring(1, Motion.springSoft));
  }, [rise, sky]);
  // Waktu berganti: tenggelam ke gelas dulu, lalu yang baru terbit.
  useEffect(() => {
    if (!shown || !phase || phase === shown) return;
    sky.value = withTiming(0, { duration: Motion.duration.tab, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }, () => scheduleOnRN(setShown, phase));
  }, [phase, shown, sky]);
  useEffect(() => {
    if (shown) sky.value = withSpring(1, Motion.springSoft);
  }, [shown, sky]);
  const rising = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - sky.value) * up }] }), [up]);
  const shining = useAnimatedStyle(() => ({ opacity: sky.value }));
  const named = name !== '';
  // Stiker "ditempel" sekali saat namanya mulai ada, bukan di setiap huruf.
  const stick = useSharedValue(1);
  useEffect(() => {
    if (!named) return;
    stick.value = 0;
    stick.value = withSpring(1, Motion.springSoft);
  }, [named, stick]);
  const sticker = useAnimatedStyle(() => ({ transform: [{ rotate: `${-14 + stick.value * 10}deg` }, { scale: 1.16 - stick.value * 0.16 }] }));
  const size = name.length > 11 ? 12 : name.length > 9 ? 14 : name.length > 7 ? 16 : named ? 19 : 14;

  return (
    <View style={{ width: WIDTH * scale, height: HEIGHT * scale, justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={[styles.box, { transform: [{ scale }] }]}>
        <Animated.View style={[styles.sky, { bottom: RIM - SUN + up }, rising]}>
          {!night && (
            <Animated.View style={[StyleSheet.absoluteFill, shining]}>
              {RAYS.map((deg) => (
                <View key={deg} style={[styles.ray, { backgroundColor: Senja.ink, transform: [{ rotate: `${deg}deg` }, { translateY: -(SUN / 2 + 11) }] }]} />
              ))}
            </Animated.View>
          )}
          <View style={[styles.sun, night && { backgroundColor: Fixed.cream }]}>
            {night ? (
              CRATERS.map((c) => <View key={c.left} style={[styles.crater, c]} />)
            ) : (
              <>
                <View style={[styles.band, { top: up * 0.36, backgroundColor: Fixed.orange }]} />
                <View style={[styles.band, { top: up * 0.63, backgroundColor: Fixed.pink }]} />
              </>
            )}
          </View>
        </Animated.View>
        <View style={styles.handle}><View style={styles.handleFill}><View style={styles.hole} /></View></View>
        <View style={styles.body} />
        <View style={styles.saucer} />
        <Animated.View style={[styles.sticker, sticker]}>
          <Text raw={named} style={[styles.name, { fontSize: size }]} numberOfLines={1} maxFontSizeMultiplier={1}>{named ? name : placeholder}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT, transformOrigin: 'left bottom' },
  sky: { position: 'absolute', left: 21, width: SUN, height: SUN },
  sun: { flex: 1, borderRadius: SUN / 2, overflow: 'hidden', backgroundColor: Fixed.yellow, ...outline },
  band: { position: 'absolute', left: 0, right: 0, height: SUN, borderTopWidth: 2, borderColor: Fixed.ink },
  crater: { position: 'absolute', borderRadius: 8, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.bg },
  // Titik putar sinar = pusat matahari.
  ray: { position: 'absolute', left: SUN / 2 - 2, top: SUN / 2 - 5, width: 4, height: 10, borderRadius: 2 },
  handle: { position: 'absolute', left: 96, bottom: 30, width: 38, height: 40, borderRadius: 20, ...outline },
  // Gagang dibuat dari garis tepi, jadi lubangnya tembus ke langit di belakangnya.
  handleFill: { flex: 1, borderWidth: 6, borderColor: Fixed.cream, borderRadius: 17 },
  hole: { flex: 1, borderRadius: 11, ...outline },
  body: { position: 'absolute', left: 8, bottom: 11, width: 100, height: 72, borderRadius: 8, borderBottomLeftRadius: 38, borderBottomRightRadius: 38, backgroundColor: Fixed.cream, ...outline },
  saucer: { position: 'absolute', left: 0, bottom: 0, width: 116, height: 14, borderRadius: 7, backgroundColor: Fixed.cream, ...outline },
  sticker: { position: 'absolute', left: 1, bottom: 34, width: 114, height: 34, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, backgroundColor: Fixed.yellow, ...outline },
  name: { fontWeight: '900', color: Fixed.ink },
});
