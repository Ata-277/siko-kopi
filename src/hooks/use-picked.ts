import { useEffect, useRef } from 'react';
import { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';

// Kotak pilihan yang baru dipilih: warnanya memudar masuk dan isinya meletup kecil.
export function usePicked(on: boolean) {
  const { field } = usePalette();
  const fill = useSharedValue(on ? 1 : 0);
  const pop = useSharedValue(1);
  const last = useRef(on);
  useEffect(() => {
    if (last.current === on) return;
    last.current = on;
    fill.value = withTiming(on ? 1 : 0, { duration: Motion.duration.fast, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    if (!on) return;
    pop.value = 0.82;
    pop.value = withSpring(1, Motion.springSoft);
  }, [on, fill, pop]);
  const box = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(fill.value, [0, 1], [field, Fixed.lilac]) }), [field]);
  const inner = useAnimatedStyle(() => ({ alignItems: 'center' as const, transform: [{ scale: pop.value }] }));
  return { box, inner };
}
