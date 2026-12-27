import React, { useEffect } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { usePalette } from '@/context/theme';

// Bentuk isi yang sedang dimuat, berdenyut pelan. Tidak dibaca pembaca layar; pemanggilnya yang memberi label.
export default function Skeleton({ style }: { style: StyleProp<ViewStyle> }) {
  const { ink } = usePalette();
  const pulse = useSharedValue(0.22);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.09, { duration: 750, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <View style={style} aria-hidden><Animated.View style={[{ flex: 1, borderRadius: 8, backgroundColor: ink }, animated]} /></View>;
}
