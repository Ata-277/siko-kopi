import React, { useState } from 'react';
import { View } from 'react-native';

import { Btn, Notice } from '@/components/ui';
import { useCafe } from '@/context/cafe-context';
import { cafeError } from '@/lib/cafe-api';
import { tableName } from '@/lib/cafe-map';
import { confirmAction } from '@/lib/confirm';
import { setScannedTable } from '@/lib/table-session';
import { leaveTable } from '@/lib/tables-api';

// Pelanggan selesai duduk. Kalau sudah memesan, staff membersihkan dulu sebelum mejanya bisa dipakai lagi.
export default function LeaveTable({ code, onDone }: { code: string; onDone: () => void }) {
  const { branch } = useCafe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const leave = async () => {
    if (!branch || !(await confirmAction('Selesai pakai meja?', `${tableName(code)} bisa dipakai orang lain setelah ini.`, 'Selesai'))) return;
    setBusy(true);
    setError('');
    try {
      await leaveTable(branch.id, code);
      setScannedTable(null);
      onDone();
    } catch (e) {
      setError(cafeError(e));
    }
    setBusy(false);
  };
  return (
    <View>
      <Btn title="Selesai pakai meja ini" icon="exit-outline" busy={busy} style={{ marginTop: 12, marginRight: 4 }} onPress={leave} />
      <Notice text={error} />
    </View>
  );
}
