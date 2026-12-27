import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import MonthCalendar, { Mark, monthOf } from '@/components/admin-more/month-calendar';
import TimeField from '@/components/admin-more/time-field';
import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import EventPoster, { posterColor } from '@/components/event-poster';
import { Btn, Field, Muted, Notice, Screen, Section } from '@/components/ui';
import Waiting from '@/components/waiting';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useStyles, useThemeMode } from '@/context/theme';
import { useFetched } from '@/hooks/use-fetched';
import { addEvent, cafeError, CafeEvent, deleteEvent, fetchEvents } from '@/lib/cafe-api';
import { dateKey, parseWib } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';

const NIGHT = '19:00';

// Tanggalnya dilingkari di kalender, dan posternya terlihat persis seperti yang nanti dibaca pelanggan di Info kafe.
export default function AdminEvents() {
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  const { data: list, error, load } = useFetched(fetchEvents);
  const [month, setMonth] = useState(() => monthOf(dateKey(Date.now())));
  const [picked, setPicked] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(NIGHT);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });

  const marks: Record<string, Mark> = {};
  list?.forEach((e, i) => { marks[dateKey(new Date(e.starts_at).getTime())] ??= { color: posterColor(i, dark), title: e.title }; });
  const at = picked ? parseWib(`${picked} ${time}`) : null;

  const save = async () => {
    if (!at) return setMsg({ text: 'Jam mulainya belum benar. Contoh: 19.00.', ok: false });
    if (at < Date.now()) return setMsg({ text: 'Jam itu sudah lewat. Pilih jam atau tanggal lain.', ok: false });
    setBusy(true);
    setMsg({ text: '', ok: true });
    try {
      await addEvent({ title: title.trim(), description: description.trim() || null, starts_at: new Date(at).toISOString() });
      setTitle('');
      setDescription('');
      setTime(NIGHT);
      setPicked(null);
      setMsg({ text: 'Posternya sudah tampil di Info kafe.', ok: true });
      await load();
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    setBusy(false);
  };

  return (
    <Screen staged title="Acara" onRefresh={load}>
      <MonthCalendar month={month} onMonth={setMonth} picked={picked} onPick={(key) => { setPicked(picked === key ? null : key); setMsg({ text: '', ok: true }); }} marks={marks} />
      <View>
        {!picked && <Muted style={styles.hint}>Ketuk tanggalnya untuk menambah acara.</Muted>}
        <Notice text={msg.ok ? msg.text : ''} ok />
        <Reveal open={!!picked}>
          <View style={styles.form}>
            <EventPoster title={title.trim() || 'Nama acaranya'} description={description.trim()} at={at ?? parseWib(`${picked} ${NIGHT}`) ?? Date.now()} index={list?.length ?? 0} />
            <Field label="Nama acara" value={title} onChangeText={setTitle} maxLength={60} placeholder="Live acoustic" />
            <View style={styles.time}><TimeField title="Mulai jam (WIB)" label="Jam mulai acara" value={time} onChange={setTime} /></View>
            <Field label="Keterangan (opsional)" value={description} onChangeText={setDescription} multiline maxLength={300} placeholder="Contoh: Gratis, cukup pesan 1 minuman." />
            {/* Di dekat tombolnya: formulirnya lebih panjang dari layar HP. */}
            <Notice text={msg.ok ? '' : msg.text} />
            <Btn title="Pasang poster" icon="megaphone" bg={STAGE.ready} style={{ marginTop: 16 }} busy={busy} disabled={title.trim().length < 3} onPress={save} />
          </View>
        </Reveal>
      </View>
      <Section title="Yang akan datang">
        <Waiting ready={!!list} error={error} onRetry={load} what="Acara" heights={[170]} />
        {list?.length === 0 && <Brutal innerStyle={{ padding: 14 }}><Muted>Belum ada acara. Poster yang kamu pasang muncul di sini dan di Info kafe.</Muted></Brutal>}
        {list?.map((e, i) => <Animated.View key={e.id} layout={layoutShift} entering={fadeIn} exiting={fadeOut}><Hung event={e} index={i} onChanged={load} /></Animated.View>)}
      </Section>
    </Screen>
  );
}

function Hung({ event: e, index, onChanged }: { event: CafeEvent; index: number; onChanged: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    if (!(await confirmAction('Copot poster ini?', `${e.title} hilang dari Info kafe dan tidak bisa dikembalikan.`, 'Copot'))) return;
    setBusy(true);
    setError('');
    try {
      await deleteEvent(e.id);
      await onChanged();
    } catch (err) {
      setError(cafeError(err));
    }
    setBusy(false);
  };
  return (
    <View>
      <EventPoster title={e.title} description={e.description} at={new Date(e.starts_at).getTime()} index={index}>
        <Btn title="Copot" icon="trash" small bg={Fixed.field} busy={busy} label={`Copot poster ${e.title}`} style={styles.remove} onPress={remove} />
      </EventPoster>
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  hint: { marginTop: 12, fontSize: 15, lineHeight: 21, color: Senja.ink },
  form: { paddingTop: 14, paddingBottom: 6 },
  time: { width: 170, marginTop: 14 },
  remove: { alignSelf: 'flex-start', marginTop: 12 },
});
