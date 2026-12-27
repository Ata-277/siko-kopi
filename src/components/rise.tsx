import React, { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

// Bagian halaman yang muncul bergiliran dari bawah. index menentukan gilirannya.
export default function Rise({ index, children }: { index: number; children: React.ReactNode }) {
  const up = useSharedValue(0);
  useEffect(() => {
    const wait = 60 + Math.min(index, Motion.maxStaggered) * Motion.stagger;
    up.value = withDelay(wait, withTiming(1, { duration: 320, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [index, up]);
  const style = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateY: (1 - up.value) * 16 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
