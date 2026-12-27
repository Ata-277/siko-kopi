import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import Animated, { Keyframe, ReduceMotion } from 'react-native-reanimated';

import { Motion, nativeOnly } from '@/constants/motion';
import { useT } from '@/context/language';

interface RollingNumberProps {
  value: number;
  format?: (value: number) => string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

// Angka bergulir per digit seperti odometer. Hanya digit yang berubah yang bergerak.
export default function RollingNumber({ value, format = String, style, accessibilityLabel }: RollingNumberProps) {
  const t = useT();
  const text = format(value);
  const previous = React.useRef(value);
  const goingUp = value >= previous.current;
  React.useEffect(() => {
    previous.current = value;
  }, [value]);
  // Saat pertama tampil angka diam; hanya perubahan nilai yang bergulir.
  // (Juga mencegah animasi bersarang dengan animasi masuk kartu induknya.)
  const mounted = React.useRef(false);
  React.useEffect(() => {
    mounted.current = true;
  }, []);

  // Geser sejauh satu baris teks (bukan setinggi layar seperti SlideIn bawaan).
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? 16;
  const shift = goingUp ? fontSize : -fontSize;
  const d = Motion.duration.fast;
  const entering = new Keyframe({
    0: { opacity: 0, transform: [{ translateY: shift }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: Motion.easeOut },
  })
    .duration(d)
    .reduceMotion(ReduceMotion.System);
  const exiting = new Keyframe({
    0: { opacity: 1, transform: [{ translateY: 0 }] },
    100: { opacity: 0, transform: [{ translateY: -shift }], easing: Motion.easeOut },
  })
    .duration(d)
    .reduceMotion(ReduceMotion.System);

  // Kunci dihitung dari kanan supaya digit satuan tetap di slot yang sama saat panjang angka berubah.
  const chars = text.split('');
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ? t(accessibilityLabel) : text}>
      {chars.map((ch, i) => {
        const slot = chars.length - i;
        const isDigit = ch >= '0' && ch <= '9';
        if (!isDigit) {
          return <Text key={`s${slot}-${ch}`} style={style}>{ch}</Text>;
        }
        return (
          <View key={`slot${slot}`} style={styles.clip}>
            {/* Penyangga tak terlihat memberi ukuran slot; digit bergerak di atasnya. */}
            <Text style={[style, styles.ghost]} importantForAccessibility="no">{ch}</Text>
            <Animated.Text
              key={`${slot}-${ch}`}
              entering={nativeOnly && mounted.current ? entering : undefined}
              exiting={nativeOnly && mounted.current ? exiting : undefined}
              style={[style, styles.digit]}>
              {ch}
            </Animated.Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  clip: { overflow: 'hidden' },
  ghost: { opacity: 0 },
  digit: { position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center' },
});
