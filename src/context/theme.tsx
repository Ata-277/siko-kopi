import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { createContext, useContext, useEffect } from 'react';
import { Appearance, Platform } from 'react-native';

import { Palette, PALETTES, ThemeMode } from '@/constants/senja';

// Bawaan terang: dipakai juga oleh layar error yang tampil di luar provider.
const ThemeContext = createContext<ThemeMode>('light');

export function ThemeModeProvider({ mode, children }: { mode: ThemeMode; children: React.ReactNode }) {
  useEffect(() => {
    const { bg } = PALETTES[mode];
    if (Platform.OS === 'web') {
      document.body.style.backgroundColor = bg;
      document.documentElement.style.colorScheme = mode;
      return;
    }
    // Dialog bawaan, keyboard, dan celah di belakang keyboard ikut gelap.
    Appearance.setColorScheme(mode);
    SystemUI.setBackgroundColorAsync(bg).catch(() => {});
  }, [mode]);
  return (
    <ThemeContext.Provider value={mode}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

// Bagian layar dengan latar yang tidak ikut tema, misalnya langit malam di mode terang.
export const ThemeScope = ({ mode, children }: { mode: ThemeMode; children: React.ReactNode }) => <ThemeContext.Provider value={mode}>{children}</ThemeContext.Provider>;
export const useThemeMode = () => useContext(ThemeContext);

export const usePalette = (): Palette => PALETTES[useContext(ThemeContext)];

// Gaya dibuat sekali per tema, lalu dipakai bersama oleh semua komponen yang sama.
const cache: Record<ThemeMode, Map<unknown, unknown>> = { light: new Map(), dark: new Map() };
function stylesFor<T>(make: (Senja: Palette) => T, mode: ThemeMode): T {
  if (!cache[mode].has(make)) cache[mode].set(make, make(PALETTES[mode]));
  return cache[mode].get(make) as T;
}
export const useStyles = <T,>(make: (Senja: Palette) => T): T => stylesFor(make, useContext(ThemeContext));
