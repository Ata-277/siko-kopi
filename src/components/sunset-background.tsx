import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';

interface SunsetBackgroundProps {
  children: React.ReactNode;
  narrow?: boolean;
}

const LINES = Array.from({ length: 100 }, (_, i) => i * 28);

export default function SunsetBackground({ children, narrow }: SunsetBackgroundProps) {
  const styles = useStyles(makeStyles);
  const { pageMax } = useBreakpoint();
  return (
    <View style={styles.root}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {LINES.map((pos) => (
          <View key={`v${pos}`} style={[styles.v, { left: pos }]} />
        ))}
        {LINES.map((pos) => (
          <View key={`h${pos}`} style={[styles.h, { top: pos }]} />
        ))}
      </View>
      <View style={[styles.page, { maxWidth: narrow ? Math.min(pageMax, 760) : pageMax }]}>{children}</View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: Senja.bg, overflow: 'hidden' },
  page: { flex: 1, width: '100%', alignSelf: 'center' },
  v: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: Senja.grid },
  h: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: Senja.grid },
});
