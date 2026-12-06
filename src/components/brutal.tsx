import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { Senja } from '@/constants/senja';

interface BrutalProps {
  children?: React.ReactNode;
  bg?: string; // warna isi kotak
  style?: StyleProp<ViewStyle>; // ukuran & margin luar
  innerStyle?: StyleProp<ViewStyle>; // padding & susunan isi
  radius?: number;
  offset?: number; // jarak bayangan keras
  onPress?: () => void;
  disabled?: boolean;
}

// Kotak neo brutalism: garis hitam tebal + bayangan hitam padat di kanan bawah.
// Bayangan dibuat dari View biasa supaya tampil sama di Android, iOS, dan web.
// Kalau bisa ditekan, kotak "turun" menutupi bayangannya.
export default function Brutal({
  children,
  bg = Senja.cream,
  style,
  innerStyle,
  radius = Senja.radius,
  offset = Senja.shadow,
  onPress,
  disabled,
}: BrutalProps) {
  const shadow = (
    <View
      pointerEvents="none"
      style={[styles.shadow, { top: offset, left: offset, right: -offset, bottom: -offset, borderRadius: radius }]}
    />
  );

  const box = (pressed: boolean) => (
    <View
      style={[
        styles.box,
        { backgroundColor: bg, borderRadius: radius },
        pressed && { transform: [{ translateX: offset }, { translateY: offset }] },
        innerStyle,
      ]}>
      {children}
    </View>
  );

  if (!onPress) {
    return (
      <View style={[{ marginRight: offset, marginBottom: offset }, style]}>
        {shadow}
        {box(false)}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[{ marginRight: offset, marginBottom: offset, opacity: disabled ? 0.6 : 1 }, style]}>
      {({ pressed }) => (
        <>
          {shadow}
          {box(pressed)}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', backgroundColor: Senja.ink },
  box: { flexGrow: 1, borderWidth: Senja.border, borderColor: Senja.ink, overflow: 'hidden' },
});
