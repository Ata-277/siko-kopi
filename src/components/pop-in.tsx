import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

// Benda yang mendarat di tempatnya begitu bagiannya terlihat. order menentukan gilirannya.
export default function PopIn({ on, order = 0, style, children }: { on: boolean; order?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const land = useSharedValue(0);
  useEffect(() => {
    if (on) land.value = withDelay(120 + order * 130, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [on, order, land]);
  const animated = useAnimatedStyle(() => ({ opacity: Math.min(1, land.value * 2), transform: [{ translateY: (1 - land.value) * -16 }, { scale: 0.85 + land.value * 0.15 }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
