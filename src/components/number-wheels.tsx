import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

// Angka di layar mesin kasir: tiap digit satu roda, berputar dari satuan ke depan. Pembaca layar membaca text sekaligus.
export default function NumberWheels({ text, size, color, label = text }: { text: string; size: number; color: string; label?: string }) {
  const chars = text.split('');
  const type = [styles.digit, { fontSize: size, lineHeight: Math.round(size * 1.2), color }];
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={label}>
      {chars.map((ch, i) => {
        // Dihitung dari kanan, supaya satuan tetap di rodanya saat angkanya memanjang.
        const slot = chars.length - i;
        return ch >= '0' && ch <= '9'
          ? <Wheel key={slot} digit={Number(ch)} order={slot - 1} size={size} type={type} />
          : <Text key={`${slot}${ch}`} style={type} maxFontSizeMultiplier={1}>{ch}</Text>;
      })}
    </View>
  );
}

function Wheel({ digit, order, size, type }: { digit: number; order: number; size: number; type: React.ComponentProps<typeof Text>['style'] }) {
  const height = Math.round(size * 1.2);
  const at = useSharedValue(0);
  useEffect(() => {
    at.value = withDelay(order * 35, withTiming(digit, { duration: 420, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [digit, order, at]);
  const turn = useAnimatedStyle(() => ({ transform: [{ translateY: -at.value * height }] }), [height]);
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Animated.View style={turn}>{DIGITS.map((n) => <Text key={n} style={type} maxFontSizeMultiplier={1}>{n}</Text>)}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  digit: { fontWeight: '900', letterSpacing: -0.5, fontVariant: ['tabular-nums'], includeFontPadding: false },
});
