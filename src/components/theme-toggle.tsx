import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { usePreferences } from '@/context/preferences-context';

const TRAVEL = 32;

// Saklar matahari/bulan. Tempatnya selalu sama: pojok kanan atas.
export default function ThemeToggle() {
  const { theme, update } = usePreferences();
  const dark = theme === 'dark';
  const position = useSharedValue(dark ? 1 : 0);
  useEffect(() => {
    position.value = withSpring(dark ? 1 : 0, Motion.springSoft);
  }, [dark, position]);
  // Kenopnya menggelinding, jadi ikonnya ikut berputar.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: position.value * TRAVEL }, { rotate: `${position.value * 360}deg` }] }));
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(Math.min(1, Math.max(0, position.value)), [0, 1], [Fixed.peach, Fixed.lilac]) }));

  return (
    <Brutal bg={dark ? Fixed.lilac : Fixed.peach} radius={22} offset={3} innerStyle={styles.track} label={`Mode gelap, ${dark ? 'aktif' : 'mati'}`} onPress={() => update({ theme: dark ? 'light' : 'dark' })}>
      <Animated.View style={[StyleSheet.absoluteFill, track]} />
      <View style={styles.side}><Ionicons name="sunny" size={16} color={Fixed.ink} /></View>
      <View style={styles.side}><Ionicons name="moon" size={15} color={Fixed.ink} /></View>
      <Animated.View style={[styles.knob, slide]}>
        <Ionicons name={dark ? 'moon' : 'sunny'} size={18} color={Fixed.ink} />
      </Animated.View>
    </Brutal>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'center', width: 76, height: 44, paddingHorizontal: 3 },
  side: { width: 32, alignItems: 'center' },
  // Kenopnya selalu terang supaya posisinya jelas di kedua mode.
  knob: { position: 'absolute', left: 3, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.cream },
});
