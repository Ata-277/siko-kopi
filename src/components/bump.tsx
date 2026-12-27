import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

// Isinya meletup kecil tiap kali nilainya berubah: angka, centang, status. Saat pertama tampil diam.
export default function Bump({ on, style, children }: { on: string | number | boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const scale = useSharedValue(1);
  const last = useRef(on);
  useEffect(() => {
    if (last.current === on) return;
    last.current = on;
    scale.value = 0.72;
    scale.value = withSpring(1, Motion.springSoft);
  }, [on, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
