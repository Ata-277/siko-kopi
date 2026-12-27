import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import { Text } from '@/components/text';
import { Btn, Muted, Notice, Screen, Section } from '@/components/ui';
import Waiting from '@/components/waiting';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { Fixed, Metric, Palette, STAGE } from '@/constants/senja';
import { useCafe } from '@/context/cafe-context';
import { usePalette, useStyles } from '@/context/theme';
import { elapsed } from '@/lib/back-office';
import { cafeError } from '@/lib/cafe-api';
import { TABLE_STATE, tableName, tableWord } from '@/lib/cafe-map';
import { clockWib, dayLabel } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';
import { AdminTable, fetchAdminTables, setTable, TableState } from '@/lib/tables-api';

const POLL_MS = 10_000;
// Yang perlu dikerjakan staff paling atas.
const GROUPS: { title: string; states: TableState[] }[] = [
  { title: 'Perlu dibersihkan', states: ['dirty'] },
  { title: 'Terisi atau dipesan', states: ['used', 'held', 'reserved'] },
  { title: 'Kosong', states: ['free'] },
];

// Semua admin. Mengosongkan meja = QR-nya bisa di-scan pelanggan berikutnya.
export default function AdminTablesScreen() {
  const { meja } = useLocalSearchParams<{ meja?: string }>();
  const { branch } = useCafe();
  const branchId = branch?.id;
  // undefined = belum terbaca, null = migrasinya belum dijalankan.
  const [list, setList] = useState<AdminTable[] | null | undefined>();
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!branchId) return;
    try {
      setList(await fetchAdminTables(branchId));
      setError('');
    } catch (e) {
      setError(cafeError(e));
    }
  }, [branchId]);
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const scanned = meja ? list?.find((t) => t.code === meja) : undefined;
  const rest = list?.filter((t) => t !== scanned) ?? [];
  const row = (t: AdminTable) => branchId && (
    <Animated.View key={t.code} layout={layoutShift} entering={fadeIn} exiting={fadeOut}><TableRow table={t} branchId={branchId} onChanged={load} /></Animated.View>
  );
  return (
    <Screen title="Meja" onRefresh={load}>
      {list === undefined && <Waiting ready={false} error={error} onRetry={load} what="Meja" heights={[84, 84, 84, 84]} />}
      {list === null && <Notice text="Status meja belum aktif. Jalankan migrasi status_meja di Supabase dulu." />}
      {!!list && !!error && <Notice text={`Belum terbaca ulang. ${error}`} />}
      {!!meja && !!list && (scanned ? <Section title="Barusan di-scan">{row(scanned)}</Section> : <Notice text={`${tableName(meja)} tidak ada di daftar. Mungkin itu stiker lama.`} />)}
      {GROUPS.map((g) => {
        const tables = rest.filter((t) => g.states.includes(t.state));
        return tables.length > 0 && <Section key={g.title} title={`${g.title} (${tables.length})`}>{tables.map(row)}</Section>;
      })}
    </Screen>
  );
}

function detail(t: AdminTable, now: number): string[] {
  const lines: string[] = [];
  if (t.state === 'used') lines.push(`${t.who ?? 'Tamu tanpa aplikasi'}, ${elapsed(now - new Date(t.since).getTime())}`);
  if (t.state === 'held' && t.held_until) lines.push(`${t.who ?? 'Pelanggan'}, lepas sendiri jam ${clockWib(t.held_until)}`);
  if (t.state === 'dirty') lines.push(`Menunggu ${elapsed(now - new Date(t.since).getTime())}`);
  if (t.active_orders.length > 0) lines.push(`Pesanan berjalan: ${t.active_orders.join(', ')}`);
  if (t.next_at) lines.push(`Reservasi ${t.next_name}, ${dayLabel(new Date(t.next_at).getTime(), now).toLowerCase()} jam ${clockWib(t.next_at)}`);
  return lines.length > 0 ? lines : [`${t.seats} kursi, lantai ${t.floor}`];
}

function TableRow({ table: t, branchId, onChanged }: { table: AdminTable; branchId: string; onChanged: () => Promise<void> }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = tableName(t.code);
  const word = tableWord(t.code);
  const change = async (state: 'free' | 'used') => {
    // Yang masih punya pesanan atau baru saja di-scan: pelanggannya kehilangan meja, jadi ditanya dulu.
    if (state === 'free' && (t.active_orders.length > 0 || t.state === 'held')) {
      const why = t.active_orders.length > 0 ? `Pesanan ${t.active_orders.join(', ')} di meja ini belum selesai.` : `${t.who ?? 'Pelanggan'} baru saja scan meja ini.`;
      if (!(await confirmAction(`Kosongkan ${word}?`, `${why} Setelah dikosongkan, orang lain bisa memakainya.`, 'Kosongkan'))) return;
    }
    setBusy(true);
    setError('');
    try {
      await setTable(branchId, t.code, state);
      await onChanged();
    } catch (e) {
      setError(cafeError(e));
    }
    setBusy(false);
  };
  // Yang dijaga untuk reservasi memang kosong; tamunya datang, tinggal ditandai.
  const empty = t.state === 'free' || t.state === 'reserved';
  return (
    <View style={styles.wrap}>
      <Brutal innerStyle={styles.row}>
        <View style={[styles.plate, { backgroundColor: TABLE_STATE[t.state].color }]}>
          <Text raw style={[styles.code, { fontSize: name.length > 8 ? 15 : 21 }]} maxFontSizeMultiplier={1.1}>{t.is_room ? 'Ruang' : name.replace('Meja ', '')}</Text>
          <Text style={styles.state} numberOfLines={2} maxFontSizeMultiplier={1.1}>{TABLE_STATE[t.state].text}</Text>
        </View>
        <View style={styles.words}>
          {detail(t, Date.now()).map((line, i) => <Muted key={line} raw style={i === 0 ? styles.first : undefined}>{line}</Muted>)}
          <Btn title={empty ? 'Terisi' : 'Kosongkan'} small bg={empty ? Senja.field : STAGE.ready} busy={busy} label={empty ? `Tandai ${word} terisi` : `Kosongkan ${word}`} style={styles.button} onPress={() => change(empty ? 'used' : 'free')} />
        </View>
      </Brutal>
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wrap: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 12 },
  plate: { alignSelf: 'stretch', width: 84, minHeight: 78, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRightWidth: Metric.border, borderColor: Senja.ink },
  code: { lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  state: { fontSize: 12, lineHeight: 15, fontWeight: '800', textAlign: 'center', color: Fixed.ink },
  words: { flex: 1, paddingVertical: 10 },
  button: { alignSelf: 'flex-start', marginTop: 8 },
  first: { fontWeight: '900', color: Senja.ink },
});
