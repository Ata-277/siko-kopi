import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';

const TRAVEL = 24;

// Saklar nyala/mati. Seluruh barisnya bisa ditekan.
export default function SwitchRow({ title, hint, value, onChange }: { title: string; hint?: string; value: boolean; onChange: (on: boolean) => void }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityLabel={t(title)} accessibilityHint={hint && t(hint)} aria-checked={value} style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <SwitchTrack value={value} />
    </Pressable>
  );
}

// Hanya gambarnya: tombol dan labelnya dari pemakai.
export function SwitchTrack({ value }: { value: boolean }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    on.value = withSpring(value ? 1 : 0, Motion.springSoft);
  }, [value, on]);
  const { field, ink } = Senja;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(Math.min(1, Math.max(0, on.value)), [0, 1], [field, Fixed.lilac]) }), [field]);
  const knob = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(Math.min(1, Math.max(0, on.value)), [0, 1], [ink, Fixed.ink]), transform: [{ translateX: on.value * TRAVEL }] }), [ink]);
  return <Animated.View style={[styles.track, track]}><Animated.View style={[styles.knob, knob]} /></Animated.View>;
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  hint: { marginTop: 1, fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.ink },
  track: { width: 58, height: 34, padding: 4, borderRadius: 17, borderWidth: 3, borderColor: Senja.ink },
  knob: { width: 20, height: 20, borderRadius: 10 },
});
