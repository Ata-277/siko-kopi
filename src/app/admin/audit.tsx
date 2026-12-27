import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Chip, Chips, Muted, Screen } from '@/components/ui';
import Waiting from '@/components/waiting';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useStyles } from '@/context/theme';
import { useFetched } from '@/hooks/use-fetched';
import { usePartSeen } from '@/hooks/use-seen';
import { AuditEntry, fetchAudit } from '@/lib/admin-api';
import { AUDIT_GROUP, AuditChange, auditChanges, auditGroup, AuditGroup, auditTitle } from '@/lib/audit';
import { clockWib, dateKey, pastDay } from '@/lib/cafe-time';
import { routes } from '@/lib/routes';

// Warna stabilonya sama dengan tab atau kunci tempat perubahannya dibuat.
const PEN: Record<AuditGroup, string> = { menu: Fixed.pink, promo: Fixed.yellow, kafe: Fixed.lilac, pesanan: Fixed.orange, staff: STAGE.ready };
// Nama cabang di info kafe berupa id acak, jadi tidak ditampilkan.
const target = (e: AuditEntry) => (e.action.startsWith('kafe') ? '' : e.target);

// Buku folio di meja kasir: jam di kiri garis merah, kejadiannya di kanan. Nilai lama dicoret, yang baru distabilo.
export default function AdminAuditScreen() {
  const styles = useStyles(makeStyles);
  const { isOwner } = useAuth();
  const { data: list, error, load } = useFetched(fetchAudit, isOwner);
  const [only, setOnly] = useState<AuditGroup | null>(null);
  if (!isOwner) return <Redirect href={routes.admin} />;

  const groups = (Object.keys(AUDIT_GROUP) as AuditGroup[]).filter((g) => list?.some((e) => auditGroup(e.action) === g));
  const shown = (list ?? []).filter((e) => !only || auditGroup(e.action) === only);
  const days = [...new Set(shown.map((e) => dateKey(new Date(e.created_at).getTime())))];
  return (
    <Screen staged title="Audit log" onRefresh={load}>
      <Waiting ready={!!list} error={error} onRetry={load} what="Catatan" heights={[40, 90, 90, 90]} />
      {list && <Muted style={styles.intro}>{list.length === 0 ? 'Belum ada catatan. Perubahan menu, promo, info kafe, dan akses staff tercatat sendiri di sini.' : 'Tercatat sendiri dan tidak bisa diubah atau dihapus siapa pun. Yang tampil 100 catatan terakhir.'}</Muted>}
      {groups.length > 1 && (
        <Chips style={styles.chips}>
          <Chip title="Semua" selected={only === null} onPress={() => setOnly(null)} />
          {groups.map((g) => <Chip key={g} title={AUDIT_GROUP[g]} selected={only === g} onPress={() => setOnly(only === g ? null : g)} />)}
        </Chips>
      )}
      {days.map((day, i) => {
        const entries = shown.filter((e) => dateKey(new Date(e.created_at).getTime()) === day);
        return <Page key={day} title={pastDay(new Date(entries[0].created_at).getTime(), Date.now())} entries={entries} first={i === 0} last={i === days.length - 1} />;
      })}
    </Screen>
  );
}

function Page({ title, entries, first, last }: { title: string; entries: AuditEntry[]; first: boolean; last: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.page, first && styles.pageFirst, last && styles.pageLast]}>
      <View style={styles.margin} />
      <Text style={styles.day} accessibilityRole="header">{title}</Text>
      {entries.map((e, i) => <Entry key={e.id} entry={e} order={i} />)}
    </View>
  );
}

function Entry({ entry: e, order }: { entry: AuditEntry; order: number }) {
  const styles = useStyles(makeStyles);
  const name = target(e);
  return (
    <View style={styles.entry}>
      <Text raw style={styles.time}>{clockWib(e.created_at)}</Text>
      <View style={styles.body}>
        <Text raw style={styles.title}>{name ? `${auditTitle(e)}: ${name}` : auditTitle(e)}</Text>
        {auditChanges(e).map((c) => <Change key={c.label} change={c} pen={PEN[auditGroup(e.action)]} order={order} />)}
        {e.reason && <Text raw style={styles.reason}>{`${e.action === 'shift_closed' ? 'Catatan' : 'Alasan'}: ${e.reason}`}</Text>}
        <Muted raw>{`oleh ${e.actor_name}`}</Muted>
      </View>
    </View>
  );
}

function Change({ change: c, pen, order }: { change: AuditChange; pen: string; order: number }) {
  const styles = useStyles(makeStyles);
  const plain = c.from === undefined && c.to === undefined;
  return (
    <View style={styles.change} accessible accessibilityLabel={plain ? `${c.label} diubah` : [c.label, c.from && `dari ${c.from}`, c.to && `menjadi ${c.to}`].filter(Boolean).join(' ')}>
      <Text style={styles.label}>{plain ? `${c.label} diubah` : c.label}</Text>
      {c.from !== undefined && <Text raw style={styles.old}>{c.from}</Text>}
      {c.to !== undefined && <Marked text={c.to} color={pen} order={order} />}
    </View>
  );
}

// Stabilonya ditarik dari kiri ke kanan begitu halamannya terlihat.
function Marked({ text, color, order }: { text: string; color: string; order: number }) {
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  const drawn = useSharedValue(0);
  useEffect(() => {
    if (seen) drawn.value = withDelay(120 + Math.min(order, Motion.maxStaggered) * 90, withTiming(1, { duration: 320, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [seen, order, drawn]);
  const stroke = useAnimatedStyle(() => ({ transform: [{ scaleX: drawn.value }] }));
  return (
    <View style={styles.marked}>
      <Animated.View style={[styles.stroke, { backgroundColor: color }, stroke]} />
      <Text raw style={styles.fresh}>{text}</Text>
    </View>
  );
}

const MARGIN = 62;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  intro: { marginBottom: 12, fontSize: 14, lineHeight: 20, color: Senja.ink },
  chips: { marginBottom: 16 },
  page: { marginHorizontal: -16, paddingRight: 16, paddingTop: 4, backgroundColor: Senja.cream, borderColor: Senja.ink },
  pageFirst: { borderTopWidth: 3 },
  pageLast: { borderBottomWidth: 3, paddingBottom: 10 },
  // Garis merah di tepi buku folio.
  margin: { position: 'absolute', left: MARGIN, top: 0, bottom: 0, width: 2, backgroundColor: Fixed.pink },
  day: { marginLeft: MARGIN + 14, marginTop: 10, marginBottom: 2, fontSize: 18, lineHeight: 24, fontWeight: '900', color: Senja.title },
  entry: { flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderColor: Senja.faint },
  time: { width: MARGIN, paddingRight: 8, textAlign: 'right', fontSize: 14, lineHeight: 22, fontWeight: '800', fontVariant: ['tabular-nums'], color: Senja.ink },
  body: { flex: 1, paddingLeft: 14 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2, marginTop: 3, marginBottom: 1 },
  label: { fontSize: 14, lineHeight: 22, fontWeight: '700', color: Senja.ink },
  old: { fontSize: 14, lineHeight: 22, fontWeight: '700', textDecorationLine: 'line-through', color: Senja.inkSoft },
  marked: { maxWidth: '100%', paddingHorizontal: 5 },
  stroke: { ...StyleSheet.absoluteFill, borderRadius: 3, transformOrigin: 'left' },
  fresh: { fontSize: 14, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  reason: { marginTop: 3, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Senja.ink },
});
