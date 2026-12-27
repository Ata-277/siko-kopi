import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/components/text';
import Brutal from '@/components/brutal';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { MenuOption, NOTE_MAX, OptionGroup, Racikan, toggleOption } from '@/lib/racikan';

const TITLES: Record<OptionGroup, string> = {
  suhu: 'Suhu & es',
  ukuran: 'Ukuran gelas',
  gula: 'Tingkat gula',
  susu: 'Jenis susu',
  tambahan: 'Tambahan (boleh lebih dari satu)',
};

interface Props {
  options: MenuOption[];
  value: Racikan;
  onChange: (next: Racikan) => void;
}

export default function RacikanPicker({ options, value, onChange }: Props) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const groups = (Object.keys(TITLES) as OptionGroup[])
    .map((key) => ({ key, items: options.filter((o) => o.group_key === key) }))
    .filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <View>
      {groups.map((group) => (
        <View key={group.key}>
          <Text style={styles.title} accessibilityRole="header">{TITLES[group.key]}</Text>
          <View style={styles.row}>
            {group.items.map((o) => {
              const selected = value.options.includes(o.key);
              return (
                <Brutal
                  key={o.key}
                  bg={selected ? Senja.lilac : Senja.cream}
                  radius={10}
                  offset={3}
                  innerStyle={styles.chip}
                  label={`${o.label}${o.price ? `, tambah ${formatRupiah(o.price)}` : ''}${selected ? ', dipilih' : ''}`}
                  onPress={() => onChange({ ...value, options: toggleOption(value.options, o) })}>
                  {selected && <Ionicons name="checkmark" size={16} color={Senja.ink} />}
                  <Text style={styles.chipText}>{o.label}</Text>
                  {o.price > 0 && <Text style={styles.price}>+{formatRupiah(o.price)}</Text>}
                </Brutal>
              );
            })}
          </View>
        </View>
      ))}

      <Text style={styles.title}>Catatan buat barista</Text>
      <TextInput
        value={value.note}
        onChangeText={(note) => onChange({ ...value, note })}
        placeholder="Contoh: alergi kacang, sedotan dipisah"
        placeholderTextColor={Senja.inkSoft}
        style={styles.note}
        maxLength={NOTE_MAX}
        multiline
        accessibilityLabel="Catatan buat barista"
      />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginTop: 20, marginBottom: 10, fontSize: 16, fontWeight: '900', color: Senja.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14 },
  chipText: { fontSize: 14, fontWeight: '800', color: Senja.ink },
  price: { fontSize: 12, fontWeight: '700', color: Senja.inkSoft },
  note: {
    minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 3, borderColor: Senja.ink,
    backgroundColor: Senja.cream, fontSize: 15, color: Senja.ink, textAlignVertical: 'top',
  },
});
