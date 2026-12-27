import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import { Text } from '@/components/text';
import { Section } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useCafe } from '@/context/cafe-context';
import { useStyles } from '@/context/theme';
import { TABLE_STATE } from '@/lib/cafe-map';
import { routes } from '@/lib/routes';
import { AdminTable, fetchAdminTables, TableState } from '@/lib/tables-api';

const GROUPS: { title: string; states: TableState[]; color: TableState }[] = [
  { title: 'Kosong', states: ['free'], color: 'free' },
  { title: 'Terisi', states: ['held', 'reserved', 'used'], color: 'used' },
  { title: 'Dibersihkan', states: ['dirty'], color: 'dirty' },
];

// Ringkasan meja di tab Kafe. Tidak tampil kalau database-nya belum punya status meja.
export default function TablesCard() {
  const styles = useStyles(makeStyles);
  const { branch } = useCafe();
  const branchId = branch?.id;
  const [list, setList] = useState<AdminTable[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (branchId) fetchAdminTables(branchId).then(setList).catch(() => {});
    }, [branchId]),
  );
  if (!list) return null;
  const counts = GROUPS.map((g) => ({ ...g, n: list.filter((t) => !t.is_room && g.states.includes(t.state)).length }));
  return (
    <Section title="Meja">
      <Brutal innerStyle={styles.row} label={`Atur meja. ${counts.map((c) => `${c.n} ${c.title.toLowerCase()}`).join(', ')}`} onPress={() => router.push(routes.adminTables)}>
        {counts.map((c) => (
          <View key={c.title} style={[styles.cell, { backgroundColor: TABLE_STATE[c.color].color }]}>
            <Bump on={c.n}><Text raw style={styles.number}>{c.n}</Text></Bump>
            <Text style={styles.word}>{c.title}</Text>
          </View>
        ))}
      </Brutal>
    </Section>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', gap: 3, overflow: 'hidden', backgroundColor: Senja.ink },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 11 },
  number: { fontSize: 30, lineHeight: 36, fontWeight: '900', color: Fixed.ink },
  word: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: Fixed.ink },
});
