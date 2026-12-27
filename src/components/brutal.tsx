import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

import { Metric, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useT } from '@/context/language';

interface BrutalProps {
  children?: React.ReactNode;
  bg?: string;
  style?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  radius?: number;
  offset?: number;
  onPress?: () => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
}

export default function Brutal({
  children,
  bg,
  style,
  innerStyle,
  radius = Metric.radius,
  offset = Metric.shadow,
  onPress,
  disabled,
  label,
  hint,
}: BrutalProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const shadow = (
    <View
      pointerEvents="none"
      style={[styles.shadow, { top: offset, left: offset, right: -offset, bottom: -offset, borderRadius: radius }]}
    />
  );

  // Tekan = kotak "turun" menutup bayangannya. Pegas supaya bisa disela (tap cepat berulang tetap mulus).
  const press = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: press.value * offset }, { translateY: press.value * offset }],
  }));

  // Kotak dengan tinggi tetap (tombol ikon, avatar) tidak boleh ikut memanjang:
  // di Android flexGrow membuatnya melar mengisi ruang kosong.
  const fixedHeight = StyleSheet.flatten(innerStyle)?.height != null;
  const box = (
    <Animated.View style={[styles.box, { backgroundColor: bg ?? Senja.cream, borderRadius: radius, flexGrow: fixedHeight ? 0 : 1 }, pressStyle, innerStyle]}>
      {children}
    </Animated.View>
  );

  if (!onPress) {
    return (
      <View style={[{ marginRight: offset, marginBottom: offset }, style]}>
        {shadow}
        {box}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (press.value = withSpring(1, Motion.springPress))}
      onPressOut={() => (press.value = withSpring(0, Motion.springPress))}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label && t(label)}
      accessibilityHint={hint && t(hint)}
      accessibilityState={{ disabled: !!disabled }}
      // Tombol kecil (30–44 px) tetap mudah diketuk jari: area sentuh diperluas.
      hitSlop={8}
      style={[{ marginRight: offset, marginBottom: offset, opacity: disabled ? 0.6 : 1 }, style]}>
      {shadow}
      {box}
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  shadow: { position: 'absolute', backgroundColor: Senja.shade },
  box: { borderWidth: Metric.border, borderColor: Senja.ink, overflow: 'hidden' },
});
