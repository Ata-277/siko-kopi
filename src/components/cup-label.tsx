import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { Text } from '@/components/text';
import { Fixed } from '@/constants/senja';

interface CupLabelProps {
  title: string;
  lines: string[];
  // Tulisan pelanggan (nama menu, alergi) tidak diterjemahkan.
  rawTitle?: boolean;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

// Stiker racikan yang ditempel di gelas pesanan. Selalu kertas terang, jadi tidak ikut tema.
export default function CupLabel({ title, lines, rawTitle, children, style }: CupLabelProps) {
  return (
    <View style={[styles.label, style]}>
      <Text raw={rawTitle} style={styles.title} numberOfLines={2}>{title}</Text>
      <View style={styles.dash}><View style={styles.dashBox} /></View>
      <View style={styles.lines}>
        {lines.map((l) => (
          <View key={l} style={styles.line}>
            <View style={styles.tick} />
            <Text style={styles.text}>{l}</Text>
          </View>
        ))}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { padding: 14, borderRadius: 10, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '900', letterSpacing: -0.2, color: Fixed.ink },
  // Garis putus = tepi atas kotak yang sisanya dipotong: Android tidak menggambar garis putus di satu sisi saja.
  dash: { height: 2, marginVertical: 9, overflow: 'hidden' },
  dashBox: { height: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink },
  lines: { flexGrow: 1, gap: 3 },
  line: { flexDirection: 'row', gap: 8 },
  tick: { width: 8, height: 8, marginTop: 6, borderRadius: 2, backgroundColor: Fixed.ink },
  text: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Fixed.ink },
});
