import { useEffect, useState } from 'react';
import { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

// Latar yang memudar dari warna lama ke warna baru, misalnya saat pagi berganti siang.
// ready = false: warnanya masih sementara (jam belum terbaca), jadi penggantinya langsung dipakai.
export function useFadingColor(color: string, ready = true) {
  const [fade, setFade] = useState({ from: color, to: color, ready });
  if (fade.to !== color) setFade({ from: fade.ready ? fade.to : color, to: color, ready });
  const mix = useSharedValue(1);
  useEffect(() => {
    mix.value = 0;
    mix.value = withTiming(1, { duration: 500, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
  }, [fade, mix]);
  return useAnimatedStyle(() => ({ backgroundColor: interpolateColor(mix.value, [0, 1], [fade.from, fade.to]) }), [fade]);
}
