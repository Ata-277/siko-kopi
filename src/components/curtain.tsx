import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import NameCup from '@/components/name-cup';
import { Motion } from '@/constants/motion';
import { SKY } from '@/constants/senja';
import { usePalette, useThemeMode } from '@/context/theme';
import { DayPhase, dayPhase } from '@/lib/day-phase';

// Menutup layar selama akun dibaca, lalu memudar dan memperlihatkan halaman di baliknya.
export default function Curtain({ on }: { on: boolean }) {
  const { bg } = usePalette();
  const dark = useThemeMode() === 'dark';
  // Tirai ada di luar halaman, jadi useDayPhase (yang mengikuti fokus halaman) tidak bisa dipakai.
  const [phase, setPhase] = useState<DayPhase | null>(() => (Platform.OS === 'web' ? null : dayPhase(new Date().getHours())));
  useEffect(() => {
    if (on) setPhase(dayPhase(new Date().getHours()));
  }, [on]);
  const [mounted, setMounted] = useState(on);
  if (on && !mounted) setMounted(true);
  const shade = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    // Halaman di baliknya baru diganti setelah akunnya terbaca. Jedanya memberi waktu tombol Masuk menampilkan centangnya.
    if (on) shade.value = withDelay(400, withTiming(1, { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
    else shade.value = withTiming(0, { duration: 320, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }, (finished) => {
      'worklet';
      if (finished) scheduleOnRN(setMounted, false);
    });
  }, [on, shade]);
  const bob = useSharedValue(0);
  useEffect(() => {
    if (!mounted) return;
    bob.value = withRepeat(withTiming(1, { duration: 620, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
    return () => cancelAnimation(bob);
  }, [mounted, bob]);
  const cover = useAnimatedStyle(() => ({ opacity: shade.value }));
  const cup = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value * -10 }, { rotate: `${(bob.value - 0.5) * 5}deg` }] }));
  if (!mounted) return null;
  return (
    <Animated.View style={[styles.cover, { backgroundColor: dark && phase ? SKY.dark[phase] : bg }, cover]} pointerEvents={on ? 'auto' : 'none'}>
      <View accessible={on} accessibilityRole="progressbar" aria-busy={on}>
        <Animated.View style={cup}><NameCup name="Siko Kopi" phase={phase} /></Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
