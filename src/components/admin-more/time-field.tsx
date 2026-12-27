import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FocusLift } from '@/components/auth-form';
import { Text, TextInput } from '@/components/text';
import { Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { typeTime } from '@/lib/back-office';
import { isTime } from '@/lib/cafe-time';

// Isian jam: cukup ketik angkanya, titiknya muncul sendiri. Nilainya "08:00", yang tampil "08.00".
export default function TimeField({ title, label, value, onChange }: { title: string; label: string; value: string; onChange: (time: string) => void }) {
  const styles = useStyles(makeStyles);
  const [focused, setFocused] = useState(false);
  const wrong = value.length === 5 && !isTime(value);
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.wrap}>
        <FocusLift on={focused} />
        <TextInput
          value={value.replace(':', '.')}
          onChangeText={(t) => onChange(typeTime(t))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectTextOnFocus
          keyboardType="number-pad"
          maxLength={5}
          placeholder="08.00"
          accessibilityLabel={label}
          style={[styles.input, wrong && styles.wrong]}
        />
      </View>
      {wrong && <Text style={styles.note}>Paling malam 23.59</Text>}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginBottom: 6, fontSize: 14, lineHeight: 19, fontWeight: '900', color: Senja.ink },
  wrap: { marginRight: 4, marginBottom: 4 },
  input: { zIndex: 1, outlineWidth: 0, height: 52, minWidth: 0, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.field, textAlign: 'center', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], color: Senja.ink },
  wrong: { borderColor: Senja.danger },
  note: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.danger },
});
