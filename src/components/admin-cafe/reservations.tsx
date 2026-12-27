import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { SENT_MS } from '@/components/admin-cafe/complaints';
import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Btn, Field, Muted, Notice, Section } from '@/components/ui';
import { fadeIn, fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';
import { cafeError, decideReservation, PURPOSE_LABEL, Reservation } from '@/lib/cafe-api';
import { tableName } from '@/lib/cafe-map';
import { clockWib, dayLabel } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';

// Yang digambar paling banyak segini; jumlah pastinya selalu ditulis.
const HEADS = 8;
const dayOf = (r: Reservation, now: number) => dayLabel(new Date(r.starts_at).getTime(), now);

// Yang menunggu jawaban di atas, lalu yang sudah diterima per hari. list urut dari yang paling dekat.
export default function Reservations({ list, onDone }: { list: Reservation[]; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const now = Date.now();
  const pending = list.filter((r) => r.status === 'pending');
  const confirmed = list.filter((r) => r.status === 'confirmed');
  return (
    <Section title="Reservasi">
      {pending.map((r, i) => (
        <Animated.View key={r.id} layout={layoutShift} exiting={fadeOut}><Request reservation={r} order={i} day={dayOf(r, now)} onDone={onDone} /></Animated.View>
      ))}
      {confirmed.length > 0 && <Text style={styles.accepted} accessibilityRole="header">Sudah diterima</Text>}
      {confirmed.length > 0 && (
        <Brutal innerStyle={styles.sheet}>
          {confirmed.map((r, i) => (
            <Animated.View key={r.id} layout={layoutShift} entering={fadeIn}>
              {(i === 0 || dayOf(r, now) !== dayOf(confirmed[i - 1], now)) && <Text style={[styles.day, i > 0 && styles.dayNext]} accessibilityRole="header">{dayOf(r, now)}</Text>}
              <View style={styles.booked}>
                <Text raw style={styles.hour}>{clockWib(r.starts_at)}</Text>
                <View style={{ flex: 1 }}>
                  <Text raw style={styles.name}>{`${r.name}, ${r.pax} orang`}</Text>
                  <Muted raw>{[r.table_code && tableName(r.table_code), PURPOSE_LABEL[r.purpose], r.admin_note].filter(Boolean).join('. ')}</Muted>
                </View>
              </View>
            </Animated.View>
          ))}
        </Brutal>
      )}
      {list.length === 0 && (
        <Brutal innerStyle={styles.empty}><Muted>Belum ada reservasi mendatang. Permintaan baru muncul di sini.</Muted></Brutal>
      )}
    </Section>
  );
}

function Request({ reservation: r, order, day, onDone }: { reservation: Reservation; order: number; day: string; onDone: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const on = usePartSeen();
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [done, setDone] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState('');
  const decide = async (accept: boolean) => {
    // Pelanggan langsung diberi tahu, dan jawabannya tidak bisa diganti.
    if (!accept && !(await confirmAction('Tolak reservasi ini?', `${r.name} langsung diberi tahu, dan jawabannya tidak bisa diganti.`, 'Tolak'))) return;
    const answer = accept ? 'yes' : 'no';
    setBusy(answer);
    setError('');
    try {
      await decideReservation(r.id, accept, note);
      setDone(answer);
      setTimeout(onDone, SENT_MS);
    } catch (e) {
      setError(cafeError(e));
      setBusy(null);
    }
  };
  return (
    <Brutal style={styles.request}>
      <View style={styles.band} accessible accessibilityLabel={`${day} jam ${clockWib(r.starts_at)}, menunggu jawaban`}>
        <Text style={styles.bandDay}>{day}</Text>
        <Text raw style={styles.bandHour}>{clockWib(r.starts_at)}</Text>
      </View>
      <View style={styles.body}>
        <Text raw style={styles.who}>{r.name}</Text>
        <View style={styles.heads} accessible accessibilityLabel={`${r.pax} orang, ${PURPOSE_LABEL[r.purpose]}`}>
          {Array.from({ length: Math.min(r.pax, HEADS) }, (_, i) => <PopIn key={i} on={on} order={order + i / 3}><Ionicons name="person" size={18} color={Senja.title} /></PopIn>)}
          <Text style={styles.pax}>{`${r.pax} orang, ${PURPOSE_LABEL[r.purpose].toLowerCase().replace('wfc', 'WFC')}`}</Text>
        </View>
        {r.table_code && <Text style={styles.pax}>{tableName(r.table_code)}</Text>}
        {r.note && (
          <View style={styles.note}>
            <Ionicons name="chatbubble-ellipses" size={18} color={Fixed.ink} style={{ marginTop: 2 }} />
            <Text raw style={styles.noteText}>{r.note}</Text>
          </View>
        )}
        {!writing && (
          <Pressable onPress={() => setWriting(true)} disabled={busy !== null} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Tulis pesan untuk ${r.name}`} style={({ pressed }) => [styles.write, pressed && { opacity: 0.7 }]}>
            <Ionicons name="create-outline" size={18} color={Senja.ink} />
            <Text style={styles.writeText}>Tambah pesan untuk pelanggan</Text>
          </Pressable>
        )}
        <Reveal open={writing && !done}>
          <View style={{ paddingBottom: 6 }}><Field label="Pesan untuk pelanggan" value={note} onChangeText={setNote} maxLength={200} placeholder="Contoh: Meja 5 di lantai 2" hint="Ikut terkirim bersama jawabanmu." /></View>
        </Reveal>
        <Notice text={error} />
        <View style={styles.actions}>
          <Btn title="Terima" icon="checkmark" bg={STAGE.ready} small busy={busy === 'yes'} disabled={busy !== null} style={{ flex: 1.7 }} label={`Terima reservasi ${r.name}`} onPress={() => decide(true)} />
          <Btn title="Tolak" bg={Senja.field} small busy={busy === 'no'} disabled={busy !== null} style={{ flex: 1 }} label={`Tolak reservasi ${r.name}`} onPress={() => decide(false)} />
        </View>
      </View>
      {done && <Stamp text={done === 'yes' ? 'Diterima' : 'Ditolak'} color={done === 'yes' ? STAGE.ready : Fixed.pink} />}
    </Brutal>
  );
}

// Cap jawaban, sebentar sebelum kartunya pindah.
function Stamp({ text, color }: { text: string; color: string }) {
  const styles = useStyles(makeStyles);
  const press = useSharedValue(0);
  useEffect(() => {
    press.value = withSpring(1, Motion.springSoft);
  }, [press]);
  const veil = useAnimatedStyle(() => ({ opacity: Math.min(1, press.value) * 0.82 }));
  const hit = useAnimatedStyle(() => ({ opacity: Math.min(1, press.value * 2), transform: [{ rotate: '-7deg' }, { scale: 1.7 - press.value * 0.7 }] }));
  return (
    <View style={styles.done} accessibilityLiveRegion="polite">
      <Animated.View style={[styles.veil, veil]} />
      <Animated.View style={[styles.stamp, { backgroundColor: color }, hit]}><Text style={styles.stampText}>{text}</Text><Text style={styles.stampNote}>Pelanggan sudah diberi tahu</Text></Animated.View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  request: { marginBottom: 16 },
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingVertical: 7, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.lilac },
  bandDay: { flex: 1, fontSize: 17, lineHeight: 23, fontWeight: '900', color: Fixed.ink },
  bandHour: { fontSize: 28, lineHeight: 36, fontWeight: '900', letterSpacing: -0.6, fontVariant: ['tabular-nums'], color: Fixed.ink },
  body: { padding: 14, paddingTop: 11 },
  who: { fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.2, color: Senja.ink },
  heads: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3, marginTop: 3 },
  pax: { marginLeft: 5, fontSize: 14, lineHeight: 20, fontWeight: '800', color: Senja.ink },
  note: { flexDirection: 'row', gap: 8, marginTop: 10, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 8, backgroundColor: Fixed.pink },
  noteText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '800', color: Fixed.ink },
  write: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 32, marginTop: 8 },
  writeText: { fontSize: 14, lineHeight: 20, fontWeight: '800', textDecorationLine: 'underline', color: Senja.ink },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  sheet: { paddingHorizontal: 14, paddingVertical: 12 },
  accepted: { marginBottom: 8, fontSize: 15, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  day: { fontSize: 15, lineHeight: 21, fontWeight: '900', color: Senja.title },
  dayNext: { marginTop: 12, paddingTop: 12, borderTopWidth: 2, borderColor: Senja.faint },
  booked: { flexDirection: 'row', gap: 14, paddingTop: 8 },
  hour: { minWidth: 62, fontSize: 21, lineHeight: 26, fontWeight: '900', letterSpacing: -0.4, fontVariant: ['tabular-nums'], color: Senja.ink },
  name: { fontSize: 16, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  empty: { padding: 14 },
  done: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: Senja.cream },
  stamp: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, borderWidth: 3, borderColor: Fixed.ink },
  stampText: { fontSize: 24, lineHeight: 30, fontWeight: '900', color: Fixed.ink },
  stampNote: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: Fixed.ink },
});
