import React from 'react';
import { View } from 'react-native';

import PickGrid from '@/components/pick-grid';
import { Btn, Muted } from '@/components/ui';
import { usePalette } from '@/context/theme';
import { TABLE_IDS, tableCode, tableId, tableName, TABLES } from '@/lib/cafe-map';
import type { TableStatus } from '@/lib/tables-api';

interface TablePickerProps {
  // null = statusnya belum terbaca: semua meja ditawarkan, database yang menolak kalau ternyata terisi.
  tables: TableStatus[] | null;
  value: string;
  onPick: (code: string) => void;
  // Boleh tanpa meja.
  optional?: boolean;
  onMap: () => void;
}

// Meja yang kosong, tinggal ditekan. Atau dipilih langsung di denah 3D.
export default function TablePicker({ tables, value, onPick, optional, onMap }: TablePickerProps) {
  const Senja = usePalette();
  const open = tables ? tables.filter((s) => !s.is_room && (s.state === 'free' || s.mine)).map((s) => s.code) : TABLE_IDS.filter((id) => id !== 'RUANG-MEETING').map(tableCode);
  // Hasil scan tetap terlihat, juga kalau baru saja diambil dan daftarnya belum dibaca ulang.
  const codes = value && !open.includes(value) ? [value, ...open] : open;
  const seats = (code: string) => {
    const id = tableId(code);
    return id ? TABLES[id].seats : null;
  };
  return (
    <View>
      <PickGrid
        columns={4}
        value={value}
        onPick={onPick}
        options={[
          ...(optional ? [{ key: '', label: 'Tanpa', note: 'meja' }] : []),
          ...codes.map((code) => ({ key: code, label: tableName(code).replace('Meja ', ''), note: seats(code) ? `${seats(code)} kursi` : undefined, full: tableName(code) })),
        ]}
      />
      <Muted style={{ marginTop: 8 }}>{open.length > 0 ? 'Yang tampil hanya meja kosong.' : 'Semua meja lagi terisi.'}</Muted>
      <Btn title="Pilih dari denah 3D" icon="cube-outline" bg={Senja.lilac} style={{ marginTop: 12, marginRight: 4 }} onPress={onMap} />
    </View>
  );
}
