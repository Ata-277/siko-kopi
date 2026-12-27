import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { qrMatrix, qrRuns } from '@/lib/qr';

// Hitam di atas putih dengan tepi kosong 4 kotak: syarat supaya mudah dipindai.
export default function QrCode({ value, size = 168 }: { value: string; size?: number }) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  const cell = Math.floor(size / (matrix.length + 8));
  return (
    <View style={[styles.box, { padding: cell * 4 }]} accessible accessibilityRole="image" accessibilityLabel={`Kode QR ${value}`}>
      {matrix.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {qrRuns(row).map((run, i) => (
            <View key={i} style={{ width: cell * run.length, height: cell, backgroundColor: run.on ? '#000000' : '#FFFFFF' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ box: { backgroundColor: '#FFFFFF', alignSelf: 'center' } });
