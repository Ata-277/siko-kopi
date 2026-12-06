import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Senja } from '@/constants/senja';
import { useBreakpoint } from '@/hooks/use-breakpoint';

interface SunsetBackgroundProps {
  children: React.ReactNode;
  // Halaman satu kolom (form, profil, keranjang) dibatasi 760px agar kartu tidak terlalu lebar
  narrow?: boolean;
}

// Garis kotak-kotak dibuat sekali, bukan tiap render.
// 100 garis x 28px = 2800px, cukup menutup layar desktop 1920px+
const LINES = Array.from({ length: 100 }, (_, i) => i * 28);

// Latar peach flat dengan pola grid tipis, gaya kertas neo brutalism
export default function SunsetBackground({ children, narrow }: SunsetBackgroundProps) {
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
      {/* Lebar konten ikut breakpoint: 560 mobile, 760 tablet, 1100 desktop */}
      <View style={[styles.page, { maxWidth: narrow ? Math.min(pageMax, 760) : pageMax }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Senja.bg, overflow: 'hidden' },
  page: { flex: 1, width: '100%', alignSelf: 'center' },
  v: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: Senja.grid },
  h: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: Senja.grid },
});
