import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import RollingNumber from '@/components/rolling-number';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';

interface AddButtonProps {
  name: string;
  onPress: () => void;
  // Tombol bertulisan; tanpa ini hanya ikon.
  title?: string;
  // Jumlah menu ini yang sudah ada di keranjang.
  inCart?: number;
  style?: StyleProp<ViewStyle>;
}

// Tambahan lebar tombol saat angkanya keluar.
export const COUNT_WIDTH = 24;

// Tombol masuk keranjang: tanda tambah berganti centang sebentar setelah diketuk,
// lalu tombolnya memanjang dan menampilkan jumlah yang sudah dipesan.
export default function AddButton({ name, onPress, title, inCart = 0, style }: AddButtonProps) {
  const [done, setDone] = useState(0);
  const swap = useSharedValue(0);
  useEffect(() => {
    if (!done) return;
    const to = (value: number) => (swap.value = withTiming(value, { duration: Motion.duration.tab, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }));
    to(1);
    const timer = setTimeout(() => to(0), 1200);
    return () => clearTimeout(timer);
  }, [done, swap]);
  const grow = useSharedValue(inCart > 0 ? 1 : 0);
  useEffect(() => {
    grow.value = withSpring(inCart > 0 ? 1 : 0, Motion.springSoft);
  }, [inCart, grow]);
  const count = useAnimatedStyle(() => ({ width: Math.max(0, grow.value) * COUNT_WIDTH, opacity: Math.min(1, Math.max(0, grow.value)) }));
  const plus = useAnimatedStyle(() => ({ opacity: 1 - swap.value, transform: [{ scale: 1 - swap.value * 0.75 }] }));
  const check = useAnimatedStyle(() => ({ opacity: swap.value, transform: [{ scale: 0.25 + swap.value * 0.75 }] }));
  return (
    <View style={style}>
      <Brutal
        bg={Fixed.orange}
        radius={10}
        offset={3}
        innerStyle={[styles.button, title ? styles.wide : styles.square]}
        label={`Tambah ${name} ke keranjang${inCart ? `, sudah ada ${inCart}` : ''}`}
        onPress={() => {
          onPress();
          setDone((n) => n + 1);
        }}>
        {!title && <Animated.View style={[styles.count, count]}>{inCart > 0 && <RollingNumber value={inCart} style={styles.title} />}</Animated.View>}
        <View style={styles.icon}>
          <Animated.View style={[styles.layer, plus]}><Ionicons name="add" size={22} color={Fixed.ink} /></Animated.View>
          <Animated.View style={[styles.layer, check]}><Ionicons name="checkmark" size={22} color={Fixed.ink} /></Animated.View>
        </View>
        {title && <Text style={styles.title}>{title}</Text>}
      </Brutal>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  square: { minWidth: 44, paddingHorizontal: 8 },
  count: { alignItems: 'center', overflow: 'hidden' },
  wide: { paddingLeft: 8, paddingRight: 14, gap: 4 },
  icon: { width: 22, height: 22 },
  layer: { position: 'absolute' },
  title: { fontSize: 15, fontWeight: '900', color: Fixed.ink },
});
