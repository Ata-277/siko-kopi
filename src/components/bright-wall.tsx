import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { Fixed, ThemeMode } from '@/constants/senja';
import { ThemeScope, useThemeMode } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useFadingColor } from '@/hooks/use-fading-color';
import type { DayPhase } from '@/lib/day-phase';

const WALL: Record<ThemeMode, Record<DayPhase, string>> = {
  light: { pagi: Fixed.yellow, siang: '#4FB3E8', sore: Fixed.pink, malam: Fixed.lilac },
  dark: { pagi: '#F5B700', siang: '#2F9BDB', sore: '#F0487F', malam: '#3DD6AE' },
};

// Dinding di halaman Pesanan dan Hadiah: ganti warna tiap waktu, tapi selalu cerah, juga malam hari dan di mode gelap.
export default function BrightWall({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const mode = useThemeMode();
  const phase = useDayPhase();
  const wall = useFadingColor(WALL[mode][phase ?? 'sore'], !!phase);
  return (
    <Animated.View style={[{ overflow: 'hidden' }, style, wall]}>
      <ThemeScope mode="light">{children}</ThemeScope>
    </Animated.View>
  );
}
