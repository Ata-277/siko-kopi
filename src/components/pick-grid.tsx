import React from 'react';
import { DimensionValue, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { useStyles } from '@/context/theme';
import { usePicked } from '@/hooks/use-picked';

export interface PickOption<K> {
  key: K;
  label: string;
  // Baris kedua yang lebih kecil, misalnya harga tambahan.
  note?: string;
  // Dibaca pembaca layar kalau label di layar disingkat.
  full?: string;
}

interface PickGridProps<K> {
  options: PickOption<K>[];
  value: K | null;
  onPick: (key: K) => void;
  columns: number;
}

// Pilihan tunggal dalam satu tabel. Garis tepi kotaknya saling menimpa, jadi terbaca sebagai satu benda.
export default function PickGrid<K extends string | number>({ options, value, onPick, columns }: PickGridProps<K>) {
  const styles = useStyles(makeStyles);
  const width = `${100 / columns}%` as DimensionValue;
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {options.map((o) => <Cell key={o.key} option={o} on={value === o.key} width={width} tight={columns > 4} onPress={() => onPick(o.key)} />)}
    </View>
  );
}

function Cell<K>({ option: o, on, width, tight, onPress }: { option: PickOption<K>; on: boolean; width: DimensionValue; tight: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const { box, inner } = usePicked(on);
  const ink = on && { color: Fixed.ink };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${t(o.full ?? o.label)}${o.note ? `, ${t(o.note)}` : ''}`}
      aria-checked={on}
      style={({ pressed }) => [styles.cell, { width }, pressed && { opacity: 0.75 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, box]} />
      <Animated.View style={inner}>
        <Text style={[styles.label, tight && styles.tight, ink]} numberOfLines={1} adjustsFontSizeToFit>{o.label}</Text>
        {o.note && <Text style={[styles.note, ink]}>{o.note}</Text>}
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingLeft: 2, paddingTop: 2 },
  cell: { minHeight: 48, paddingHorizontal: 1, paddingVertical: 6, marginLeft: -2, marginTop: -2, marginRight: 2, marginBottom: 2, borderWidth: 2, borderColor: Senja.ink, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '900', textAlign: 'center', color: Senja.ink },
  // Lima kolom di HP kecil: "Normal" tetap utuh.
  tight: { fontSize: 13.5 },
  note: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: Senja.ink },
});
