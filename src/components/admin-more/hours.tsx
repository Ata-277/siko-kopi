import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import TimeField from '@/components/admin-more/time-field';
import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import SwitchRow from '@/components/switch-row';
import { Text } from '@/components/text';
import { Btn, Muted, Notice, Section } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';
import { DAY_STARTS, litParts } from '@/lib/back-office';
import { cafeError, CafeInfo, saveCafeInfo } from '@/lib/cafe-api';
import { DAY_NAMES, DayHours, isTime } from '@/lib/cafe-time';

// Senin dulu, Minggu terakhir.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const TICKS = [6, 12, 18, 24];
const USUAL = { open: '08:00', close: '22:00' };
const text = (h: DayHours) => (!h ? 'Libur' : h.open === h.close ? '24 jam' : `${h.open.replace(':', '.')}–${h.close.replace(':', '.')}`);
const wrong = (h: DayHours) => !!h && (!isTime(h.open) || !isTime(h.close));

// Lampu kafe selama seminggu: satu baris satu hari, menyala selama kafenya buka. Barisnya diketuk untuk mengubah jamnya.
export default function OpeningHours({ info, onSaved }: { info: CafeInfo; onSaved: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [hours, setHours] = useState<DayHours[]>(info.hours);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const today = new Date(Date.now() + 7 * 3_600_000).getUTCDay();
  const changed = JSON.stringify(hours) !== JSON.stringify(info.hours);
  const setDay = (d: number, value: DayHours) => {
    setMsg({ text: '', ok: true });
    setHours((prev) => prev.map((h, i) => (i === d ? value : h)));
  };

  const save = async () => {
    const bad = WEEK.find((d) => wrong(hours[d]));
    if (bad !== undefined) {
      setOpen(bad);
      return setMsg({ text: `Jam hari ${DAY_NAMES[bad]} belum lengkap. Tulis seperti 08.00.`, ok: false });
    }
    setBusy(true);
    setMsg({ text: '', ok: true });
    try {
      await saveCafeInfo(info.branch_id, { hours });
      await onSaved();
      setOpen(null);
      setMsg({ text: 'Jam buka tersimpan.', ok: true });
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    setBusy(false);
  };

  return (
    <Section title="Jam buka (WIB)">
      <Brutal>
        <View style={styles.axis} aria-hidden>
          <View style={styles.name} />
          <View style={styles.scale}>{TICKS.map((t) => <Text raw key={t} style={[styles.tick, { left: `${((t - DAY_STARTS) / 24) * 100}%` }]} maxFontSizeMultiplier={1}>{String(t % 24).padStart(2, '0')}</Text>)}</View>
          <View style={styles.clock} />
        </View>
        {WEEK.map((d, i) => (
          <DayRow key={d} name={DAY_NAMES[d]} hours={hours[d]} order={i} today={d === today} open={open === d} onToggle={() => setOpen(open === d ? null : d)}>
            <SwitchRow title={`Buka hari ${DAY_NAMES[d]}`} value={!!hours[d]} onChange={(on) => setDay(d, on ? (info.hours[d] ?? USUAL) : null)} />
            <Edit day={d} hours={hours[d]} onChange={(h) => setDay(d, h)} onAll={() => setHours(hours.map(() => hours[d]))} />
          </DayRow>
        ))}
      </Brutal>
      <Muted style={styles.hint}>Boleh tutup lewat tengah malam, misalnya 17.00 sampai 01.00. Buka 24 jam: isi 00.00 sampai 00.00.</Muted>
      <Notice text={msg.text} ok={msg.ok} />
      <Btn title={changed ? 'Simpan jam buka' : 'Belum ada yang diubah'} icon={changed ? 'checkmark' : undefined} bg={STAGE.ready} busy={busy} disabled={!changed} style={{ marginTop: 12 }} onPress={save} />
    </Section>
  );
}

function Edit({ day, hours: h, onChange, onAll }: { day: number; hours: DayHours; onChange: (h: DayHours) => void; onAll: () => void }) {
  const styles = useStyles(makeStyles);
  if (!h) return null;
  return (
    <>
      <View style={styles.times}>
        <TimeField title="Buka" label={`Jam buka hari ${DAY_NAMES[day]}`} value={h.open} onChange={(open) => onChange({ ...h, open })} />
        <TimeField title="Tutup" label={`Jam tutup hari ${DAY_NAMES[day]}`} value={h.close} onChange={(close) => onChange({ ...h, close })} />
      </View>
      <Btn title="Pakai jam ini tiap hari" icon="copy" small bg={Fixed.lilac} disabled={wrong(h)} style={styles.all} onPress={onAll} />
    </>
  );
}

function DayRow({ name, hours, order, today, open, onToggle, children }: { name: string; hours: DayHours; order: number; today: boolean; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.row, order > 0 && styles.next]}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={`${name}${today ? ', hari ini' : ''}, ${text(hours).replace('–', ' sampai ')}`} accessibilityHint="Ubah jamnya" aria-expanded={open} style={({ pressed }) => [styles.head, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.name, styles.nameText, today && { color: Senja.title }]} maxFontSizeMultiplier={1.1}>{name.slice(0, 3)}</Text>
        <View style={styles.night}>{litParts(hours).map(([from, to], i) => <Lamp key={i} from={from} to={to} order={order} />)}</View>
        <View style={styles.clock}>
          <Text raw style={[styles.clockText, !hours && { color: Senja.inkSoft }, wrong(hours) && { color: Senja.danger }]} maxFontSizeMultiplier={1.1}>{text(hours)}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={Senja.ink} />
        </View>
      </Pressable>
      <Reveal open={open}><View style={styles.edit}>{children}</View></Reveal>
    </View>
  );
}

// Lampunya menyala dari jam buka ke arah jam tutup, dan memanjang atau memendek saat jamnya diubah.
function Lamp({ from, to, order }: { from: number; to: number; order: number }) {
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  const a = useSharedValue(from);
  const b = useSharedValue(from);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const move = { duration: 420, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion };
    a.value = withTiming(from, move);
    b.value = lit ? withTiming(to, move) : withDelay(120 + order * 60, withTiming(to, move), Motion.reduceMotion);
    if (!lit) setLit(true);
  }, [seen, from, to, order, lit, a, b]);
  const glow = useAnimatedStyle(() => ({ left: `${a.value * 100}%`, width: `${Math.max(0, b.value - a.value) * 100}%` }));
  return <Animated.View style={[styles.lamp, glow]} />;
}

const NAME = 38;
const CLOCK = 104;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  axis: { flexDirection: 'row', height: 26, paddingHorizontal: 12, borderBottomWidth: 2, borderColor: Senja.faint },
  scale: { flex: 1 },
  tick: { position: 'absolute', top: 5, width: 24, marginLeft: -12, textAlign: 'center', fontSize: 12, lineHeight: 16, fontWeight: '800', color: Senja.inkSoft },
  row: { paddingHorizontal: 12 },
  next: { borderTopWidth: 2, borderColor: Senja.faint },
  head: { flexDirection: 'row', alignItems: 'center', height: 50 },
  name: { width: NAME },
  nameText: { fontSize: 15, lineHeight: 20, fontWeight: '900', color: Senja.ink },
  night: { flex: 1, height: 20, overflow: 'hidden', borderRadius: 6, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Fixed.purple },
  lamp: { position: 'absolute', top: 0, bottom: 0, backgroundColor: Fixed.yellow },
  clock: { width: CLOCK, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  clockText: { fontSize: 13, lineHeight: 18, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -0.2, color: Senja.ink },
  edit: { paddingBottom: 14 },
  times: { flexDirection: 'row', gap: 12, marginTop: 4 },
  all: { alignSelf: 'flex-start', marginTop: 10 },
  hint: { marginTop: 10, color: Senja.ink },
});
