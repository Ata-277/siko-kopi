import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import Rise from '@/components/rise';
import SearchField from '@/components/search-field';
import { Text } from '@/components/text';
import { Btn, Chip, Muted } from '@/components/ui';
import { layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import type { BranchOrders } from '@/hooks/use-branch-orders';
import { pastDay, startOfDay } from '@/lib/cafe-time';
import { Bucket, bucketOf, BUCKETS, Fulfillment, FULFILLMENT_LABEL, needsAttention, PAYMENT_LABEL, statusLabel } from '@/lib/order-workflow';
import { specialNotes } from '@/lib/order-notes';
import type { Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

type Sort = 'oldest' | 'newest';
const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} jam lalu` : new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};

const HISTORY_BUCKETS: Bucket[] = ['completed', 'cancelled'];
const COLOR: Record<Bucket, string> = { new: STAGE.new, awaiting: STAGE.new, confirmed: STAGE.queue, preparing: STAGE.making, ready: STAGE.ready, delivery: STAGE.delivery, completed: STAGE.done, cancelled: STAGE.scheduled };
// Kelompok yang isinya bisa beda status; di kelompok lain statusnya sama dengan nama kelompoknya.
const MIXED: Bucket[] = ['delivery', 'cancelled'];
const PAGE = 20;
const MAX_LINES = 4;

// Semua pesanan per status (active) atau arsipnya (history). start = kelompok yang langsung dibuka.
export default function OrderList({ mode, data, start }: { mode: 'active' | 'history'; data: BranchOrders; start?: Bucket }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { orders, now } = data;
  const buckets = BUCKETS.filter((b) => (mode === 'history') === HISTORY_BUCKETS.includes(b.key));
  const [bucket, setBucket] = useState<Bucket>(() => start ?? (mode === 'history' ? 'completed' : (buckets.find((b) => orders.some((o) => bucketOf(o) === b.key))?.key ?? 'new')));
  const [first] = useState(bucket);
  const row = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [method, setMethod] = useState<Fulfillment | 'all'>('all');
  // Antrean aktif: yang paling lama menunggu di atas. Arsip: terbaru di atas.
  const [sort, setSort] = useState<Sort>(mode === 'history' ? 'newest' : 'oldest');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const counts = useMemo(() => {
    const c: Record<Bucket, number> = { new: 0, awaiting: 0, confirmed: 0, preparing: 0, ready: 0, delivery: 0, completed: 0, cancelled: 0 };
    for (const o of orders) c[bucketOf(o)] += 1;
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders
      .filter((o) => bucketOf(o) === bucket)
      .filter((o) => method === 'all' || o.fulfillment === method)
      .filter((o) => !q || o.code.toLowerCase().includes(q) || (o.customer_name ?? '').toLowerCase().includes(q))
      .sort((a, b) => {
        const d = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return sort === 'oldest' ? d : -d;
      });
  }, [orders, bucket, method, query, sort]);

  const filtered = query.trim() !== '' || method !== 'all';
  const name = buckets.find((b) => b.key === bucket)?.label.toLowerCase().replace(/^pesanan /, '');
  // Penanda hari hanya di arsip: antrean aktif hampir selalu hari ini.
  const dayOf = (o: Order) => startOfDay(new Date(o.created_at).getTime());

  return (
    <Rise index={0}>
      <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.buckets}>
        {buckets.map((b) => {
          const on = bucket === b.key;
          return (
            // Kelompok yang terbuka saat halaman ini muncul bisa ada di luar layar, jadi barisnya digulir ke sana sekali.
            <View key={b.key} onLayout={b.key === first ? (e) => row.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 16), animated: false }) : undefined}>
              <Brutal bg={on ? COLOR[b.key] : Senja.cream} radius={10} offset={3} innerStyle={styles.bucket} label={`${b.label}, ${counts[b.key]} pesanan${on ? ', dipilih' : ''}`} onPress={() => { setBucket(b.key); setLimit(PAGE); }}>
                <Text style={[styles.bucketText, on && { color: Fixed.ink }]}>{b.label}</Text>
                <Bump on={counts[b.key]}><Text raw style={[styles.bucketCount, on ? { color: Fixed.ink } : counts[b.key] === 0 && { color: Senja.inkSoft }]}>{counts[b.key]}</Text></Bump>
              </Brutal>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.filters}>
        <View style={{ flex: 1 }}><SearchField value={query} onChange={setQuery} placeholder="Kode atau nama" label="Cari pesanan" /></View>
        <SortButton sort={sort} onPress={() => setSort((s) => (s === 'oldest' ? 'newest' : 'oldest'))} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.methods}>
        {(['all', 'dine_in', 'takeaway', 'delivery'] as const).map((m) => <Chip key={m} title={m === 'all' ? 'Semua' : FULFILLMENT_LABEL[m]} selected={method === m} onPress={() => setMethod(m)} />)}
      </ScrollView>

      {visible.length === 0 && (
        <Brutal innerStyle={styles.empty}>
          <Text style={styles.emptyText}>{filtered ? 'Tidak ada yang cocok.' : `Tidak ada pesanan ${name}.`}</Text>
          {filtered && <Btn title="Hapus pencarian dan filter" small bg={STAGE.done} style={{ marginTop: 12 }} onPress={() => { setQuery(''); setMethod('all'); }} />}
        </Brutal>
      )}
      {visible.slice(0, limit).map((o, i) => (
        <Animated.View key={o.id} layout={layoutShift}>
          {mode === 'history' && (i === 0 || dayOf(o) !== dayOf(visible[i - 1])) && <Text style={styles.day} accessibilityRole="header">{pastDay(new Date(o.created_at).getTime(), now)}</Text>}
          <OrderRow order={o} now={now} showStatus={MIXED.includes(bucket)} />
        </Animated.View>
      ))}
      {visible.length > limit && <Btn title={`Tampilkan ${Math.min(PAGE, visible.length - limit)} lagi`} bg={Senja.field} style={{ marginTop: 4 }} onPress={() => setLimit(limit + PAGE)} />}
      {mode === 'history' && visible.length > 0 && visible.length <= limit && <Muted style={styles.end}>Riwayat berisi paling banyak 200 pesanan dari 7 hari terakhir.</Muted>}
    </Rise>
  );
}

// Panahnya berbalik saat urutannya dibalik.
function SortButton({ sort, onPress }: { sort: Sort; onPress: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const newest = sort === 'newest';
  const turn = useSharedValue(newest ? 1 : 0);
  useEffect(() => {
    turn.value = withTiming(newest ? 1 : 0, { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [newest, turn]);
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={styles.sort} label={newest ? 'Urutan: terbaru dulu' : 'Urutan: terlama dulu'} hint="Balik urutannya" onPress={onPress}>
      <Animated.View style={arrow}><Ionicons name="arrow-up" size={17} color={Senja.ink} /></Animated.View>
      <Text style={styles.sortText}>{newest ? 'Terbaru' : 'Terlama'}</Text>
    </Brutal>
  );
}

function OrderRow({ order: o, now, showStatus }: { order: Order; now: number; showStatus: boolean }) {
  const styles = useStyles(makeStyles);
  const late = needsAttention(o, now);
  const items = o.items ?? [];
  const notes = specialNotes(o);
  return (
    <Brutal style={styles.gap} innerStyle={styles.card} label={`Pesanan ${o.code}, ${statusLabel(o.status, o.fulfillment)}`} onPress={() => router.push(routes.adminOrder(o.id))}>
      <View style={styles.cardTop}>
        <Text raw style={styles.cardTitle}>{o.queue_no ? `#${o.queue_no}` : o.code}</Text>
        {!!o.queue_no && <Text raw style={styles.code}>{o.code}</Text>}
        <View style={{ flex: 1 }} />
        <Text style={[styles.time, late && styles.timeLate]}>{ago(o.created_at, now)}</Text>
      </View>
      <Text raw style={styles.meta}>{o.customer_name ?? 'Pelanggan'}, {FULFILLMENT_LABEL[o.fulfillment].toLowerCase()}</Text>
      {!!notes && <Text raw style={styles.special}>{notes}</Text>}
      <View style={styles.items}>
        {items.slice(0, MAX_LINES).map((it) => (
          <Text raw key={it.id} style={styles.item}>
            <Text raw style={styles.itemQty}>{it.quantity}× {it.product_name}</Text>
            {Object.keys(it.customization ?? {}).length > 0 ? `, ${Object.values(it.customization).join(', ')}` : ''}
          </Text>
        ))}
        {items.length > MAX_LINES && <Text style={styles.item}>{`+${items.length - MAX_LINES} menu lain`}</Text>}
      </View>
      <View style={styles.cardBottom}>
        <View style={styles.tags}>
          {showStatus && <Text style={[styles.tag, { backgroundColor: COLOR[bucketOf(o)] }]}>{statusLabel(o.status, o.fulfillment)}</Text>}
          <Text style={[styles.tag, { backgroundColor: o.payment_status === 'unpaid' ? Fixed.pink : Fixed.lilac }]}>{PAYMENT_LABEL[o.payment_status]}</Text>
        </View>
        <Text raw style={styles.total}>{formatRupiah(o.total)}</Text>
      </View>
    </Brutal>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  // Deretan kelompoknya digulir sampai tepi layar, bukan terpotong di tengah.
  bleed: { marginHorizontal: -16 },
  buckets: { gap: 8, paddingHorizontal: 16, paddingBottom: 6 },
  bucket: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44 },
  bucketText: { fontSize: 14, lineHeight: 19, fontWeight: '800', color: Senja.ink },
  bucketCount: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Senja.title },
  filters: { flexDirection: 'row', gap: 10, marginTop: 12 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 50 },
  sortText: { fontSize: 14, lineHeight: 19, fontWeight: '800', color: Senja.ink },
  methods: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18 },
  empty: { padding: 16 },
  emptyText: { fontSize: 15, lineHeight: 21, fontWeight: '800', color: Senja.ink },
  day: { marginTop: 4, marginBottom: 10, fontSize: 18, lineHeight: 24, fontWeight: '900', color: Senja.title },
  gap: { marginBottom: 14 },
  card: { padding: 14 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Senja.ink },
  code: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.inkSoft },
  time: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: Senja.inkSoft },
  timeLate: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, overflow: 'hidden', backgroundColor: Fixed.pink, color: Fixed.ink },
  meta: { marginTop: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Senja.inkSoft },
  special: { marginTop: 4, fontSize: 14, lineHeight: 20, fontWeight: '900', color: Senja.title },
  items: { gap: 2, marginTop: 8 },
  item: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.inkSoft },
  itemQty: { fontWeight: '800', color: Senja.ink },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12 },
  tags: { flexDirection: 'row', gap: 6, flexShrink: 1, flexWrap: 'wrap' },
  tag: { fontSize: 13, lineHeight: 18, fontWeight: '900', color: Fixed.ink, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, overflow: 'hidden' },
  total: { fontSize: 17, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  end: { marginTop: 4, textAlign: 'center' },
});
