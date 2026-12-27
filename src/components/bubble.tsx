import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { usePalette } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';

// Balon obrolan. Ekornya menunjuk ke yang berbicara: kiri = kafe, kanan = pelanggan.
// pop = gilirannya muncul dari ekornya, begitu bagiannya terlihat. Tanpa pop langsung tampil.
export default function Bubble({ side, bg, pop, style, children }: { side: 'left' | 'right'; bg: string; pop?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { ink } = usePalette();
  const seen = usePartSeen();
  const talk = useSharedValue(pop === undefined ? 1 : 0);
  useEffect(() => {
    if (pop !== undefined && seen) talk.value = withDelay(60 + pop * 110, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [pop, seen, talk]);
  const grow = useAnimatedStyle(() => ({ opacity: Math.min(1, talk.value * 2), transform: [{ scale: 0.8 + talk.value * 0.2 }] }));
  return (
    <Animated.View style={[{ transformOrigin: side === 'left' ? 'left bottom' : 'right bottom' }, { alignSelf: side === 'left' ? 'flex-start' : 'flex-end', [side === 'left' ? 'marginLeft' : 'marginRight']: 9 }, style, grow]}>
      <View style={[styles.box, { borderColor: ink, backgroundColor: bg }]}>{children}</View>
      {/* Kotak kecil yang diputar: dua sisi luarnya bergaris, dua sisi dalamnya menutup garis balon. */}
      <View style={[styles.tail, { borderColor: ink, backgroundColor: bg }, side === 'left' ? { left: -7, borderLeftWidth: 3, borderBottomWidth: 3 } : { right: -7, borderRightWidth: 3, borderTopWidth: 3 }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 3 },
  tail: { position: 'absolute', bottom: 13, width: 15, height: 15, transform: [{ rotate: '45deg' }] },
});
