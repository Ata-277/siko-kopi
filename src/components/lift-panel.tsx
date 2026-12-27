import React, { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Metric } from '@/constants/senja';
import { useT } from '@/context/language';
import type { CafeView } from '@/lib/cafe-map';

// Urutannya seperti bangunannya: luar di atas, lantai 1 paling bawah.
const STOPS: { view: CafeView; title: string }[] = [
  { view: 'luar', title: 'Luar' },
  { view: 2, title: 'Lantai 2' },
  { view: 1, title: 'Lantai 1' },
];
const STEP = 46;

interface LiftPanelProps {
  view: CafeView;
  onChange: (view: CafeView) => void;
  // Mendatar di bawah gambar 2D, supaya tidak menutupi meja di gambarnya.
  row?: boolean;
}

// Panel tombol lift. Kotak kuningnya bergerak ke lantai yang dipilih.
export default function LiftPanel({ view, onChange, row }: LiftPanelProps) {
  const t = useT();
  const { width } = useWindowDimensions();
  const stops = row ? [STOPS[0], STOPS[2], STOPS[1]] : STOPS;
  // Lebar satu tombol: layar dikurangi tepi layar, garis, dan jarak dalam panelnya.
  const step = row ? (Math.min(width, 480) - 32 - Metric.shadow - 2 * (Metric.border + 5)) / 3 : STEP;
  const at = stops.findIndex((s) => s.view === view);
  const car = useSharedValue(at);
  useEffect(() => {
    car.value = withSpring(at, Motion.springSoft);
  }, [at, car]);
  const style = useAnimatedStyle(() => ({ transform: [row ? { translateX: car.value * step } : { translateY: car.value * step }] }));
  return (
    <View style={styles.wrap}>
      <View style={styles.shadow} pointerEvents="none" />
      <View style={[styles.panel, row ? styles.row : styles.column]} accessibilityRole="radiogroup" accessibilityLabel={t('Pilih lantai')}>
        <Animated.View style={[styles.car, row ? { width: step } : styles.carWide, style]} pointerEvents="none" />
        {stops.map((s) => (
          <Pressable key={s.title} style={[styles.stop, row && { width: step }]} onPress={() => onChange(s.view)} accessibilityRole="radio" accessibilityLabel={t(s.title)} aria-checked={s.view === view}>
            <Text style={styles.text} numberOfLines={1} maxFontSizeMultiplier={1.2}>{s.title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginRight: Metric.shadow, marginBottom: Metric.shadow },
  shadow: { position: 'absolute', top: Metric.shadow, left: Metric.shadow, right: -Metric.shadow, bottom: -Metric.shadow, borderRadius: 14, backgroundColor: Fixed.ink },
  panel: { padding: 5, borderRadius: 14, borderWidth: Metric.border, borderColor: Fixed.ink, backgroundColor: Fixed.cream },
  row: { flexDirection: 'row' },
  column: { width: 100 },
  carWide: { right: 5 },
  car: { position: 'absolute', top: 5, left: 5, height: STEP, borderRadius: 8, backgroundColor: Fixed.yellow },
  stop: { height: STEP, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, lineHeight: 20, fontWeight: '900', color: Fixed.ink },
});
