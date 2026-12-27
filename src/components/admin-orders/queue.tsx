import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import PopIn from '@/components/pop-in';
import Rise from '@/components/rise';
import { Text } from '@/components/text';
import { Btn, IconName, Muted, Notice, Strong } from '@/components/ui';
import { fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import type { BranchOrders } from '@/hooks/use-branch-orders';
import { BarGroup, barGroupOf, minutesSince, modifiersOf, nextLabel, nextStep } from '@/lib/bar-queue';
import { dateTimeWib } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';
import { Bucket, bucketOf, isFinal, isRunning, orderErrorMessage } from '@/lib/order-workflow';
import { adminTransition, Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

// Lewat dari ini kartunya ditandai. Terjadwal dan yang sedang diantar tidak dihitung.
const LATE_MIN: Partial<Record<BarGroup, number>> = { new: 5, queue: 10, making: 15, ready: 15 };

const PLACE = { dine_in: { icon: 'restaurant', text: 'Makan di tempat' }, takeaway: { icon: 'bag-handle', text: 'Bawa pulang' }, delivery: { icon: 'bicycle', text: 'Antar' } } as const;

function Flag({ icon, text, bg = Fixed.lilac }: { icon: IconName; text: string; bg?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.flag, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={17} color={Fixed.ink} />
      <Text style={styles.flagText}>{text}</Text>
    </View>
  );
}

// Kepala kartu. Warnanya terisi dari kiri selama pesanannya menunggu; penuh = sudah terlalu lama.
// Yang tidak punya batas tunggu (terjadwal, diantar) langsung penuh tanpa tanda.
function Band({ order: o, group, now }: { order: Order; group: BarGroup; now: number }) {
  const styles = useStyles(makeStyles);
  const minutes = minutesSince(o.created_at, now);
  const limit = o.pickup_at ? undefined : LATE_MIN[group];
  const late = limit !== undefined && minutes >= limit;
  const part = limit === undefined ? 1 : Math.min(1, minutes / limit);
  const wait = minutes < 60 ? `${minutes} mnt` : `${Math.floor(minutes / 60)} jam`;
  const [width, setWidth] = useState(0);
  const fill = useSharedValue(limit === undefined ? 1 : 0);
  useEffect(() => {
    fill.value = withDelay(220, withTiming(part, { duration: 500, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [part, fill]);
  const level = useAnimatedStyle(() => ({ transform: [{ translateX: (fill.value - 1) * width }] }), [width]);
  // Alarmnya bergoyang sekali saat batasnya lewat.
  const ring = useSharedValue(0);
  useEffect(() => {
    if (!late) return;
    const leg = (deg: number) => withTiming(deg, { duration: 80, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
    ring.value = withDelay(700, withSequence(leg(-18), leg(16), leg(-12), leg(8), leg(0)), Motion.reduceMotion);
  }, [late, ring]);
  const alarm = useAnimatedStyle(() => ({ transform: [{ rotate: `${ring.value}deg` }] }));
  return (
    <Pressable
      style={({ pressed }) => [styles.band, pressed && styles.bandPressed]}
      onPress={() => router.push(routes.adminOrder(o.id))}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="button"
      accessibilityLabel={`Detail ${o.code}, menunggu ${wait}${late ? ', terlalu lama' : ''}`}>
      {width > 0 && <Animated.View style={[styles.level, { backgroundColor: STAGE[group] }, level]} />}
      <Text raw style={styles.number}>{o.queue_no ? `#${o.queue_no}` : o.code}</Text>
      {!o.pickup_at && (
        <View style={[styles.time, late && styles.timeLate]}>
          {late && <Animated.View style={alarm}><Ionicons name="alarm" size={17} color={Fixed.yellow} /></Animated.View>}
          <Text style={[styles.timeText, late && styles.timeTextLate]}>{wait}</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={22} color={Fixed.ink} />
    </Pressable>
  );
}

function OrderCard({ order: o, group, now, busy, locked, error, onNext }: { order: Order; group: BarGroup; now: number; busy: boolean; locked: boolean; error: string; onNext: (o: Order) => void }) {
  const styles = useStyles(makeStyles);
  const next = nextStep(o);
  // Tombolnya berwarna tahap yang dituju, sama dengan gelas di meja bar.
  const goal = next && (barGroupOf({ ...o, status: next }, now) ?? 'done');
  const place = PLACE[o.fulfillment];
  return (
    <Brutal style={styles.gap}>
      <Band order={o} group={group} now={now} />
      <View style={styles.body}>
        <Text raw style={styles.who}>{o.customer_name ?? 'Pelanggan'}{o.queue_no ? <Text raw style={styles.code}>{`  ${o.code}`}</Text> : null}</Text>
        <View style={styles.flags}>
          <Flag icon={place.icon} text={o.fulfillment === 'dine_in' && o.table_no ? `Meja ${o.table_no}` : place.text} bg={Fixed.peach} />
          {o.pickup_at && <Flag icon="time" text={`Diambil ${dateTimeWib(o.pickup_at)}`} />}
          {o.tumbler && <Flag icon="leaf" text="Pakai tumbler" />}
          {o.no_straw && <Flag icon="remove-circle" text="Tanpa sedotan" />}
        </View>

        {(o.items ?? []).map((it) => (
          <View key={it.id} style={styles.item}>
            {/* Lebih dari satu gampang terlewat, jadi kotaknya menyala. */}
            <View style={[styles.qty, it.quantity > 1 && styles.qtyMany]}><Text raw style={[styles.qtyText, it.quantity > 1 && { color: Fixed.ink }]}>{it.quantity}×</Text></View>
            <View style={{ flex: 1 }}>
              <Text raw style={styles.itemName}>{it.product_name}</Text>
              {modifiersOf(it).length > 0 && <Text raw style={styles.modifiers}>{modifiersOf(it).join(', ')}</Text>}
              {!!it.customization?.Catatan && <Note text={it.customization.Catatan} />}
              {it.person && <Muted raw>{`Untuk ${it.person}`}</Muted>}
            </View>
          </View>
        ))}
        {o.note && <Note text={o.note} />}
        {group === 'delivery' && o.delivery_address && <Muted raw style={{ marginTop: 10 }}>{`Antar ke ${o.delivery_address}`}</Muted>}

        <Notice text={error} />
        {next && <Btn title={nextLabel(o, next)} bg={STAGE[goal ?? 'done']} busy={busy} disabled={locked} style={styles.next} label={`${nextLabel(o, next)}, ${o.code}`} onPress={() => onNext(o)} />}
      </View>
    </Brutal>
  );
}

function Note({ text }: { text: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.note}>
      <Ionicons name="chatbubble-ellipses" size={18} color={Fixed.ink} style={{ marginTop: 2 }} />
      <Text raw style={styles.noteText}>{text}</Text>
    </View>
  );
}

// Saat halaman dibuka kartunya naik bergiliran. Yang datang sesudahnya mendarat dari atas.
function Enter({ late, index, children }: { late: boolean; index: number; children: React.ReactNode }) {
  const [landing] = useState(late);
  return landing ? <PopIn on>{children}</PopIn> : <Rise index={index}>{children}</Rise>;
}

interface BarQueueProps {
  data: BranchOrders;
  groups: { key: BarGroup; label: string; orders: Order[] }[];
  // Hanya tahap ini yang tampil.
  only: BarGroup | null;
  onShowOld: (bucket: Bucket) => void;
}

// Papan kerja barista: satu kartu besar per pesanan, satu tombol untuk langkah berikutnya.
export default function BarQueue({ data, groups, only, onShowOld }: BarQueueProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { orders, now, load } = data;
  const [busyId, setBusyId] = useState<number | null>(null);
  // Ditampilkan di kartunya: barista belum tentu sedang di atas layar.
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOpened(true), 600);
    return () => clearTimeout(timer);
  }, []);
  const old = orders.filter((o) => !isFinal(o.status) && !isRunning(o, now));

  const next = async (o: Order) => {
    const to = nextStep(o);
    if (!to) return;
    // Selesai berarti uang sudah diterima dan tidak bisa dibatalkan, jadi satu-satunya langkah yang ditanya dulu.
    if (to === 'completed' && !(await confirmAction('Selesaikan pesanan?', o.payment_status === 'unpaid' ? `${o.code} akan tercatat lunas. Pastikan ${formatRupiah(o.total)} sudah diterima.` : `${o.code} sudah diserahkan ke pelanggan?`, 'Selesai'))) return;
    setBusyId(o.id);
    setError(null);
    try {
      await adminTransition(o.id, o.status, to);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await load();
    } catch (e) {
      setError({ id: o.id, text: orderErrorMessage(e) });
      // Tidak ditunggu: saat internet putus, memuat ulang bisa lama dan tombol ikut terkunci.
      load();
    }
    setBusyId(null);
  };

  return (
    <View>
      {old.length > 0 && !only && (
        <Brutal bg={Fixed.pink} style={styles.gap} innerStyle={styles.old} label={`${old.length} pesanan lama belum ditutup. Buka daftarnya.`} onPress={() => onShowOld(bucketOf(old[old.length - 1]))}>
          <Ionicons name="hourglass" size={24} color={Fixed.ink} />
          <View style={{ flex: 1 }}>
            <Strong style={{ color: Fixed.ink }}>{`${old.length} pesanan lama belum ditutup`}</Strong>
            <Muted style={{ color: Fixed.ink }}>Sudah lebih dari 12 jam. Selesaikan atau batalkan.</Muted>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Fixed.ink} />
        </Brutal>
      )}
      {groups.map((g, i) => (
        // Disembunyikan, bukan dilepas: kartunya tidak perlu masuk lagi saat tahapnya berganti.
        <View key={g.key} style={only !== null && only !== g.key && { display: 'none' }}>
          <View style={styles.groupRow} accessible accessibilityRole="header" accessibilityLabel={`${g.label}, ${g.orders.length} pesanan`}>
            <View style={[styles.mark, { backgroundColor: STAGE[g.key] }]} />
            <Text style={styles.group}>{g.label}</Text>
          </View>
          {g.orders.map((o, j) => (
            <Animated.View key={o.id} layout={layoutShift} exiting={fadeOut}>
              <Enter late={opened} index={i + j + 1}>
                <OrderCard order={o} group={g.key} now={now} busy={busyId === o.id} locked={busyId !== null} error={error?.id === o.id ? error.text : ''} onNext={next} />
              </Enter>
            </Animated.View>
          ))}
        </View>
      ))}
      {groups.length === 0 && (
        <Rise index={1}>
          <Brutal innerStyle={styles.empty}>
            <Ionicons name="cafe" size={28} color={Senja.title} />
            <View style={{ flex: 1 }}>
              <Strong>Bar lagi kosong</Strong>
              <Muted>Pesanan baru langsung muncul di sini.</Muted>
            </View>
          </Brutal>
        </Rise>
      )}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  gap: { marginBottom: 18 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6, marginBottom: 10 },
  mark: { width: 16, height: 16, borderRadius: 5, borderWidth: 2, borderColor: Senja.ink },
  group: { fontSize: 18, lineHeight: 24, fontWeight: '900', color: Senja.title },
  band: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 58, paddingLeft: 14, paddingRight: 8, overflow: 'hidden', borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.cream },
  bandPressed: { opacity: 0.8 },
  level: { ...StyleSheet.absoluteFill },
  number: { flex: 1, fontSize: 30, lineHeight: 38, fontWeight: '900', letterSpacing: -0.8, color: Fixed.ink },
  time: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32 },
  timeLate: { paddingHorizontal: 10, borderRadius: 8, backgroundColor: Fixed.ink },
  timeText: { fontSize: 18, lineHeight: 24, fontWeight: '900', color: Fixed.ink },
  timeTextLate: { fontSize: 17, color: Fixed.yellow },
  body: { padding: 14, paddingTop: 12 },
  who: { fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  code: { fontSize: 13, fontWeight: '700', color: Senja.inkSoft },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 10, borderRadius: 8 },
  flagText: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Fixed.ink },
  item: { flexDirection: 'row', gap: 12, marginTop: 14 },
  qty: { minWidth: 38, height: 32, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  qtyMany: { backgroundColor: Fixed.yellow },
  qtyText: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  itemName: { fontSize: 20, lineHeight: 27, fontWeight: '900', letterSpacing: -0.2, color: Senja.ink },
  modifiers: { marginTop: 1, fontSize: 16, lineHeight: 23, fontWeight: '700', color: Senja.ink },
  note: { flexDirection: 'row', gap: 8, marginTop: 8, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 8, backgroundColor: Fixed.pink },
  noteText: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  next: { marginTop: 18 },
  old: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
});
