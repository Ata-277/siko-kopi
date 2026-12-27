import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import Bump from '@/components/bump';
import PickGrid from '@/components/pick-grid';
import ReservedTable from '@/components/reserved-table';
import SubPage, { WallText } from '@/components/sub-page';
import { Text } from '@/components/text';
import { Btn, Field, Notice, SheetTitle, Stepper } from '@/components/ui';
import { Accent, Fixed, lit, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';
import { cafeError, cancelReservation, createReservation, fetchReservations, Purpose, PURPOSE_LABEL, Reservation } from '@/lib/cafe-api';
import { tableName } from '@/lib/cafe-map';
import { calendarPage, clockWib, dateTimeWib, dayLabel, slotsForDay } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';
import { BookableTable, fetchBookableTables } from '@/lib/tables-api';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { usePicked } from '@/hooks/use-picked';

const STATUS: Record<Reservation['status'], { text: string; bg: Accent }> = {
  pending: { text: 'Menunggu jawaban kafe', bg: 'yellow' },
  confirmed: { text: 'Dikonfirmasi', bg: 'lilac' },
  rejected: { text: 'Belum bisa', bg: 'pink' },
  cancelled: { text: 'Dibatalkan', bg: 'cream' },
};
const PURPOSE_SHORT: Record<Purpose, string> = { nongkrong: 'Nongkrong', wfc: 'Kerja', acara: 'Acara privat' };
const DAY = 86_400_000;
// Mejanya dipilihkan kafe.
const ANY = 'bebas';
const LEAD = 75; // server meminta minimal 1 jam; sisanya untuk waktu mengisi

export default function ReservationScreen() {
  const styles = useStyles(makeStyles);
  const t = useT();
  const { user, profile } = useAuth();
  const { branch, info, reload } = useCafe();
  const [list, setList] = useState<Reservation[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [pax, setPax] = useState(2);
  const [purpose, setPurpose] = useState<Purpose>('nongkrong');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const now = Date.now();
  const userId = user?.id;
  // Dari denah: mejanya sudah ditunjuk.
  const { meja } = useLocalSearchParams<{ meja?: string }>();
  const [table, setTable] = useState<string>(meja ?? ANY);
  // Pilihan meja untuk jam yang dipilih. list null = database belum mengenal reservasi per meja.
  const [choice, setChoice] = useState<{ at: number; list: BookableTable[] | null } | null>(null);
  const branchId = branch?.id;
  const loadTables = useCallback(async () => {
    if (!branchId || !time) return;
    const list = await fetchBookableTables(branchId, new Date(time).toISOString()).catch(() => null);
    setChoice({ at: time, list });
  }, [branchId, time]);
  useEffect(() => {
    loadTables();
  }, [loadTables]);
  const offered = choice && choice.at === time ? choice.list : null;
  const wanted = offered?.find((o) => o.code === table);
  const problem = !wanted ? '' : !wanted.available ? `${tableName(table)} sudah dipesan di jam itu.` : pax > wanted.seats ? `${tableName(table)} hanya muat ${wanted.seats} orang.` : '';
  const chosen = wanted && !problem ? table : null;

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setList(await fetchReservations());
      setListFailed(false);
    } catch {
      setListFailed(true);
    }
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const send = async () => {
    if (!branch || !time) return;
    setBusy(true);
    setMsg(null);
    try {
      await createReservation(branch.id, new Date(time).toISOString(), pax, purpose, note, chosen);
      setMsg({ text: 'Permintaan terkirim. Kamu dapat notifikasi begitu kafe menjawab.', ok: true });
      setTime(null);
      setNote('');
      await load();
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
      loadTables();
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: Reservation) => {
    if (!(await confirmAction('Batalkan reservasi?', `${dateTimeWib(r.starts_at)}, ${r.pax} orang.`, 'Ya, batalkan'))) return;
    setMsg(null);
    try {
      await cancelReservation(r.id);
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    await load();
  };

  const days = info ? Array.from({ length: 14 }, (_, d) => d).filter((d) => slotsForDay(info.hours, d, now, 60, LEAD).length > 0) : [];
  const selectedDay = day ?? days[0] ?? 0;
  const dayText = dayLabel(now + selectedDay * DAY, now);
  const isLive = (r: Reservation) => (r.status === 'pending' || r.status === 'confirmed') && new Date(r.starts_at).getTime() > now;
  const live = list.filter(isLive).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = list.filter((r) => !isLive(r));
  const name = profile?.nickname?.trim() || profile?.full_name?.trim() || user?.email?.split('@')[0] || '';

  const wall = !userId ? (
    <WallText title="Pesan tempat dulu" text="Masuk dulu supaya kafe tahu reservasi ini atas nama siapa.">
      <Btn title="Masuk atau daftar" style={{ marginTop: 14, marginRight: 4, marginBottom: 20 }} onPress={() => router.push('/login')} />
      <ReservedTable pax={2} when="Hari dan jamnya kamu pilih" name="Siko Kopi" />
    </WallText>
  ) : info ? (
    <ReservedTable pax={pax} when={time ? `${dayText} · jam ${clockWib(time)}` : `${dayText} · jamnya belum`} name={name} />
  ) : (
    <WallText title="Jadwal kafe belum bisa dimuat" text="Cek internetmu, lalu coba lagi.">
      <Btn title="Coba lagi" style={{ marginTop: 14, marginRight: 4, marginBottom: 20 }} onPress={reload} />
    </WallText>
  );

  return (
    <SubPage staged title="Reservasi" wall={wall} wallStyle={{ paddingBottom: 0 }} onRefresh={userId ? () => Promise.all([load(), reload()]) : undefined}>
      <Notice text={listFailed ? 'Reservasimu belum bisa dimuat. Tarik ke bawah untuk mencoba lagi.' : ''} />
      {live.length > 0 && (
        <>
          <SheetTitle>Reservasimu</SheetTitle>
          {live.map((r) => <Booking key={r.id} r={r} onCancel={() => cancel(r)} />)}
        </>
      )}

      {userId && info && (
        <>
          <SheetTitle>Hari apa?</SheetTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.days} accessibilityRole="radiogroup">
            {days.map((d) => {
              const p = calendarPage(now, d);
              const label = dayLabel(now + d * DAY, now);
              return <Day key={d} on={selectedDay === d} label={label} name={d < 2 ? label : t(p.day).slice(0, 3)} date={p.date} sunday={p.sunday} onPress={() => { setDay(d); setTime(null); }} />;
            })}
          </ScrollView>

          <SheetTitle>Jam berapa?</SheetTitle>
          <PickGrid columns={4} value={time} onPick={setTime} options={slotsForDay(info.hours, selectedDay, now, 60, LEAD).map((s) => ({ key: s, label: clockWib(s) }))} />

          <SheetTitle>Berapa orang?</SheetTitle>
          <Stepper value={pax} min={1} max={50} unit="orang" onChange={setPax} />

          {time !== null && !!offered && (
            <>
              <SheetTitle>Meja mana?</SheetTitle>
              <PickGrid
                columns={4}
                value={chosen ?? ANY}
                onPick={setTable}
                options={[
                  { key: ANY, label: 'Bebas', note: 'dari kafe', full: 'Bebas, dipilihkan' },
                  ...offered.filter((o) => o.available && o.seats >= pax).map((o) => ({ key: o.code, label: o.is_room ? 'Ruang' : tableName(o.code).replace('Meja ', ''), note: `${o.seats} kursi`, full: tableName(o.code) })),
                ]}
              />
              <Text style={styles.hint}>{problem ? `${problem} Pilih yang lain, atau biarkan Bebas.` : 'Mejanya dijaga 2 jam sejak jam yang kamu pilih.'}</Text>
            </>
          )}

          <SheetTitle>Untuk apa?</SheetTitle>
          <PickGrid columns={3} value={purpose} onPick={setPurpose} options={(Object.keys(PURPOSE_SHORT) as Purpose[]).map((p) => ({ key: p, label: PURPOSE_SHORT[p], full: PURPOSE_LABEL[p] }))} />
          <Field label="Catatan (opsional)" value={note} onChangeText={setNote} maxLength={200} multiline placeholder="Contoh: dekat colokan, bawa kue ulang tahun" />

          <Btn title={time ? `Ajukan ${dayText}, ${clockWib(time)}` : 'Pilih jam dulu'} style={{ marginTop: 20, marginRight: 4 }} busy={busy} disabled={!time} onPress={send} />
          <Text style={styles.hint}>Kafe menjawab dulu, baru mejanya pasti.</Text>
        </>
      )}
      {msg && <Notice text={msg.text} ok={msg.ok} />}

      {past.length > 0 && (
        <>
          <SheetTitle>Yang sudah lewat</SheetTitle>
          {past.map((r) => <Booking key={r.id} r={r} />)}
        </>
      )}
    </SubPage>
  );
}

function Day({ on, label, name, date, sunday, onPress }: { on: boolean; label: string; name: string; date: number; sunday: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const { box, inner } = usePicked(on);
  const ink = on && { color: Fixed.ink };
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityLabel={t(label)} aria-checked={on} style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && { opacity: 0.75 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, box]} />
      <Animated.View style={inner}>
        <Text style={[styles.dayName, ink]}>{name}</Text>
        <Text raw style={[styles.date, ink, sunday && (on ? { color: Fixed.danger } : styles.sunday)]}>{date}</Text>
      </Animated.View>
    </Pressable>
  );
}

// Lembar tanggal di kiri, warnanya mengikuti jawaban kafe.
function Booking({ r, onCancel }: { r: Reservation; onCancel?: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const at = new Date(r.starts_at).getTime();
  const p = calendarPage(at);
  const t = useT();
  const sheet = lit(Senja[STATUS[r.status].bg], Senja.ink);
  return (
    <Animated.View style={styles.booking} entering={fadeIn} exiting={fadeOut} layout={layoutShift}>
      <Bump on={r.status} style={[styles.sheet, { backgroundColor: sheet.bg }]}>
        <Text raw style={[styles.sheetDate, { color: sheet.ink }]}>{p.date}</Text>
        <Text raw style={[styles.sheetMonth, { color: sheet.ink }]}>{t(p.month).slice(0, 3)}</Text>
      </Bump>
      <View style={{ flex: 1 }}>
        <Text style={styles.strong}>{STATUS[r.status].text}</Text>
        <Text style={styles.text}>{p.day}, {clockWib(at)} · {`${r.pax} orang`} · {PURPOSE_LABEL[r.purpose]}</Text>
        {r.table_code && <Text style={styles.text}>{tableName(r.table_code)}</Text>}
        {r.admin_note && <Text style={styles.text}>{`Dari kafe: ${r.admin_note}`}</Text>}
        {onCancel && <Btn title="Batalkan" label="Batalkan reservasi" small bg={Senja.field} style={{ alignSelf: 'flex-start', marginTop: 10 }} onPress={onCancel} />}
      </View>
    </Animated.View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  days: { gap: 8, paddingHorizontal: 16 },
  day: { minWidth: 58, height: 74, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: Senja.ink, overflow: 'hidden' },
  dayOn: { borderWidth: 3 },
  dayName: { fontSize: 13, lineHeight: 17, fontWeight: '800', color: Senja.ink },
  date: { fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6, color: Senja.ink },
  // Merah seperti kalender di rumah, dan tetap terbaca di mode gelap.
  sunday: { color: Senja.danger },
  hint: { marginTop: 10, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  booking: { flexDirection: 'row', gap: 14, marginBottom: 18 },
  sheet: { width: 56, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 5, borderWidth: 3, borderColor: Senja.ink },
  sheetDate: { fontSize: 25, lineHeight: 28, fontWeight: '900', color: Senja.ink },
  sheetMonth: { fontSize: 13, lineHeight: 16, fontWeight: '800', color: Senja.ink },
  strong: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  text: { marginTop: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
});
