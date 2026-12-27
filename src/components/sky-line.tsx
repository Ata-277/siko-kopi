import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';
import type { DayPhase } from '@/lib/day-phase';

export const LINE_HEIGHT = 88;
const SEGMENTS = 14;
// Tali sedikit miring dan melengkung; t = 0 di tepi kiri layar, 1 di tepi kanan.
const ropeY = (t: number) => 12 + 12 * t + 64 * t * (1 - t);

interface HangProps {
  // Letak di tali, dan lebar bendanya.
  t: number;
  size: number;
  width: number;
  wind: SharedValue<number>;
  // Ayunan paling jauh (derajat).
  swing: number;
  children: React.ReactNode;
}

function Hang({ t, size, width, wind, swing, children }: HangProps) {
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(wind.value + t * 5) * swing}deg` }] }), [t, swing]);
  return <Animated.View style={[styles.hang, { left: t * width - size / 2, top: ropeY(t) - 3, width: size }, style]}>{children}</Animated.View>;
}

function Bird({ t, width, wind, color, eye, flip }: { t: number; width: number; wind: SharedValue<number>; color: string; eye: string; flip?: boolean }) {
  // Sekali tiap putaran angin, burungnya melompat kecil.
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.max(0, Math.sin(wind.value + t * 9) - 0.97) * 220 }, { scaleX: flip ? -1 : 1 }] }), [t, flip]);
  return (
    <Animated.View style={[styles.bird, { left: t * width - 15, top: ropeY(t) - 23 }, style]}>
      <View style={[styles.birdTail, { backgroundColor: color }]} />
      <View style={[styles.birdBody, { backgroundColor: color }]} />
      <View style={styles.beak} />
      <View style={[styles.birdHead, { backgroundColor: color }]}><View style={[styles.birdEye, { backgroundColor: eye }]} /></View>
      <View style={[styles.birdLeg, { backgroundColor: color }]} />
    </Animated.View>
  );
}

// Seutas tali dari potongan lurus; y(t) = tingginya dari kiri (0) ke kanan (1).
export function Rope({ width, y }: { width: number; y: (t: number) => number }) {
  const { ink } = usePalette();
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const [a, b] = [i / SEGMENTS, (i + 1) / SEGMENTS];
    const dx = (b - a) * width;
    const dy = y(b) - y(a);
    const length = Math.hypot(dx, dy) + 2;
    return <View key={i} style={[styles.rope, { backgroundColor: ink, width: length, transform: [{ translateX: ((a + b) / 2) * width - length / 2 }, { translateY: (y(a) + y(b)) / 2 - 1.5 }, { rotate: `${Math.atan2(dy, dx)}rad` }] }]} />;
  });
}

const Peg = ({ left }: { left: number }) => <View style={[styles.peg, { left }]} />;

// Seutas tali di atas gelas. Isinya mengikuti jam, seperti tali di halaman rumah:
// pagi burung hinggap, siang celemek dan lap dijemur, sore layangan nyangkut, malam lampu dinyalakan.
export default function SkyLine({ phase, width }: { phase: DayPhase | null; width: number }) {
  const { ink, bg } = usePalette();
  const wind = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      wind.value = 0;
      wind.value = withRepeat(withTiming(Math.PI * 2, { duration: 4600, easing: Easing.linear, reduceMotion: Motion.reduceMotion }), -1, false, undefined, Motion.reduceMotion);
      return () => cancelAnimation(wind);
    }, [wind]),
  );
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = 0;
    enter.value = withSpring(1, Motion.springSoft);
  }, [phase, enter]);
  const entering = useAnimatedStyle(() => ({ opacity: Math.min(1, enter.value), transform: [{ translateY: (enter.value - 1) * 30 }] }));
  const on = { width, wind };

  return (
    <View style={{ width, height: LINE_HEIGHT }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Rope width={width} y={ropeY} />
      <Animated.View style={[StyleSheet.absoluteFill, entering]}>
        {phase === 'pagi' && (
          <>
            <Bird {...on} t={0.17} color={ink} eye={bg} />
            <Bird {...on} t={0.27} color={ink} eye={bg} flip />
            <Bird {...on} t={0.79} color={ink} eye={bg} flip />
          </>
        )}
        {phase === 'siang' && (
          <>
            <Hang {...on} t={0.2} size={44} swing={3}>
              <View style={styles.bib} />
              <View style={styles.apron}><View style={styles.pocket} /></View>
              <Peg left={11} /><Peg left={28} />
            </Hang>
            <Hang {...on} t={0.7} size={30} swing={4}>
              <View style={styles.towel}><View style={styles.stripe} /><View style={styles.stripe} /></View>
              <Peg left={12} />
            </Hang>
            <Hang {...on} t={0.84} size={36} swing={3}>
              <View style={[styles.towel, styles.towelWide]} />
              <Peg left={3} /><Peg left={28} />
            </Hang>
          </>
        )}
        {phase === 'sore' && (
          <Hang {...on} t={0.8} size={72} swing={5}>
            <View style={styles.kite}>
              <View style={styles.kitePaper}>
                <View style={[styles.kitePart, { backgroundColor: Fixed.lilac }]} /><View style={[styles.kitePart, { backgroundColor: Fixed.cream }]} />
                <View style={[styles.kitePart, { backgroundColor: Fixed.cream }]} /><View style={[styles.kitePart, { backgroundColor: Fixed.lilac }]} />
              </View>
            </View>
            <View style={styles.tail}>
              {[-24, 18, -14].map((deg) => <View key={deg} style={[styles.ribbon, { transform: [{ rotate: `${deg}deg` }] }]} />)}
            </View>
          </Hang>
        )}
        {/* Satu lampu putus, seperti biasa. */}
        {phase === 'malam' && [0.08, 0.24, 0.41, 0.6, 0.76, 0.92].map((t, i) => (
          <Hang key={t} {...on} t={t} size={20} swing={4}>
            <View style={[styles.socket, { backgroundColor: ink }]} />
            <View style={[styles.bulb, i === 4 && { backgroundColor: '#4A3366' }]} />
          </Hang>
        ))}
      </Animated.View>
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  // Letaknya lewat transform: left/top dibulatkan ke piksel dan membuat talinya patah-patah.
  rope: { position: 'absolute', left: 0, top: 0, height: 3, borderRadius: 2 },
  hang: { position: 'absolute', alignItems: 'center', transformOrigin: 'top' },
  peg: { position: 'absolute', top: -3, width: 6, height: 13, borderRadius: 2, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },

  bird: { position: 'absolute', width: 30, height: 24 },
  birdBody: { position: 'absolute', left: 4, bottom: 4, width: 20, height: 14, borderRadius: 7, borderTopLeftRadius: 9, borderBottomLeftRadius: 11, transform: [{ rotate: '-14deg' }] },
  birdHead: { position: 'absolute', left: 15, top: 0, width: 12, height: 12, borderRadius: 6 },
  birdEye: { position: 'absolute', left: 6, top: 4, width: 3, height: 3, borderRadius: 2 },
  beak: { position: 'absolute', left: 25, top: 4, width: 6, height: 5, borderTopRightRadius: 4, borderBottomRightRadius: 2, backgroundColor: Fixed.orange },
  birdTail: { position: 'absolute', left: -4, bottom: 5, width: 13, height: 5, borderRadius: 1, transform: [{ rotate: '-24deg' }] },
  birdLeg: { position: 'absolute', left: 14, bottom: 0, width: 2, height: 6 },

  bib: { width: 24, height: 17, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: Fixed.orange, ...outline, borderBottomWidth: 0 },
  apron: { width: 42, height: 34, marginTop: -1, alignItems: 'center', paddingTop: 5, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: Fixed.orange, ...outline },
  pocket: { width: 18, height: 12, borderRadius: 3, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
  towel: { width: 30, height: 40, justifyContent: 'flex-end', gap: 4, paddingBottom: 5, borderRadius: 2, backgroundColor: Fixed.cream, ...outline },
  towelWide: { width: 36, height: 27, backgroundColor: Fixed.pink },
  stripe: { height: 4, backgroundColor: Fixed.pink },

  // Persegi yang diputar 45 derajat lalu ditarik memanjang; miring karena nyangkut.
  kite: { marginTop: -5, height: 66, justifyContent: 'center', transform: [{ rotate: '-16deg' }, { scaleY: 1.22 }] },
  kitePaper: { width: 46, height: 46, flexDirection: 'row', flexWrap: 'wrap', borderRadius: 2, overflow: 'hidden', backgroundColor: Fixed.cream, transform: [{ rotate: '45deg' }], ...outline },
  kitePart: { width: 20, height: 20 },
  tail: { marginTop: 1, marginLeft: 20, width: 2, height: 40, alignItems: 'center', justifyContent: 'space-evenly', backgroundColor: Fixed.ink },
  ribbon: { width: 14, height: 7, borderRadius: 2, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },

  socket: { width: 8, height: 8, borderRadius: 2 },
  bulb: { width: 19, height: 21, marginTop: -2, borderRadius: 10, backgroundColor: Fixed.yellow, borderWidth: 2, borderColor: Fixed.ink },
});
