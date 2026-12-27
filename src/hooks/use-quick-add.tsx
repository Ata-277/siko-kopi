import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { useCart } from '@/context/cart-context';
import type { Product } from '@/data/products';
import type { Racikan } from '@/lib/racikan';

// Tombol + cepat: masuk keranjang dengan racikan standar (atau yang diberikan), lalu tampilkan konfirmasi singkat.
export function useQuickAdd() {
  const { addToCart } = useCart();
  const [last, setLast] = useState({ name: '', times: 0 });

  const add = useCallback(
    (product: Product, racikan?: Racikan) => {
      addToCart(product, racikan);
      setLast((now) => ({ name: product.name, times: now.times + 1 }));
    },
    [addToCart],
  );

  return { add, toast: last.times > 0 ? <Toast name={last.name} times={last.times} /> : null };
}

// Naik dari bawah, lalu turun lagi. Ditekan berulang: tetap tampil dan memantul kecil.
function Toast({ name, times }: { name: string; times: number }) {
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(true);
  const up = useSharedValue(0);
  useEffect(() => {
    setOpen(true);
    if (up.value > 0.8) up.value = 0.8;
    up.value = withSpring(1, Motion.springSoft);
    const timer = setTimeout(() => {
      up.value = withTiming(0, { duration: Motion.duration.base, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
      setOpen(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [times, up]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, up.value * 1.6), transform: [{ translateY: (1 - up.value) * 28 }] }));
  return (
    <Animated.View style={[styles.toast, style]} pointerEvents="none" accessibilityLiveRegion="polite" aria-hidden={!open}>
      <Text style={styles.text}>{name} masuk keranjang</Text>
    </Animated.View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  toast: {
    position: 'absolute', bottom: 16, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 10, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.yellow,
  },
  text: { color: Fixed.ink, fontWeight: '900', fontSize: 13 },
});
