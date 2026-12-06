import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Senja } from '@/constants/senja';

interface SunsetSceneProps {
  height: number;
  children?: React.ReactNode; // teks yang ditaruh di langit
}

// Pemandangan senja flat: langit ungu, matahari kuning setengah tenggelam,
// laut oranye dengan garis pink. Dibuat dari View saja, jadi ringan dan
// ukurannya ikut lebar layar (HP maupun desktop).
export default function SunsetScene({ height, children }: SunsetSceneProps) {
  const sun = Math.round(height * 0.75);
  const sea = Math.round(height * 0.32);

  return (
    <View style={[styles.sky, { height }]}>
      <View
        style={[
          styles.sun,
          { width: sun, height: sun, borderRadius: sun / 2, bottom: sea - sun / 2, marginLeft: -sun / 2 },
        ]}
      />
      <View style={[styles.sea, { height: sea }]}>
        <View style={[styles.wave, { top: sea * 0.3, width: '55%', left: '8%' }]} />
        <View style={[styles.wave, { top: sea * 0.62, width: '35%', right: '10%' }]} />
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { width: '100%', backgroundColor: Senja.purple, overflow: 'hidden' },
  sun: {
    position: 'absolute',
    left: '68%',
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.yellow,
  },
  sea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.orange,
  },
  wave: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: Senja.pink, borderWidth: 2, borderColor: Senja.ink },
  content: { padding: 16 },
});
