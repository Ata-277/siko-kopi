import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import QrCode from '@/components/qr-code';
import ReviewList from '@/components/review-card';
import SunsetBackground from '@/components/sunset-background';
import { Btn, Section } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useCafe } from '@/context/cafe-context';
import { formatRupiah } from '@/data/products';
import { dateTimeWib } from '@/lib/cafe-time';
import { cancelOrderTracking, getOrderTracking, OrderTracking } from '@/lib/notifications';
import EtaCard from '@/components/eta-card';
import { HistoryList, OrderTimeline } from '@/components/order-timeline';
import { confirmAction, showMessage } from '@/lib/confirm';
import { useReorder } from '@/hooks/use-reorder';
import { getOrderStage } from '@/lib/order-stage';
import { FULFILLMENT_LABEL, isFinal, orderErrorMessage, PAYMENT_LABEL, statusLabel } from '@/lib/order-workflow';
import { cancelMyOrder, fetchHistory, fetchOrderByCode, Order, StatusHistory, subscribeOrders, unsubscribe } from '@/lib/orders-api';
import { routes } from '@/lib/routes';

type Step = { key: string; title: string; desc: string; icon: keyof typeof Ionicons.glyphMap };

const STEPS: Step[] = [
  { key: 'received', title: 'Pesanan diterima', desc: 'Kasir sudah menerima pesananmu', icon: 'receipt-outline' },
  { key: 'brewing', title: 'Sedang diseduh', desc: 'Barista menyiapkan minumanmu', icon: 'cafe-outline' },
  { key: 'ready', title: 'Siap diambil', desc: 'Ambil di meja pickup, sebut kodenya', icon: 'bag-check-outline' },
];

const FROM_LABEL: Record<string, string> = {
  foreground: 'Dibuka dari notifikasi saat app terbuka',
  background: 'Dibuka dari notifikasi di latar belakang',
  'cold-start': 'App dibuka dari notifikasi (cold start)',
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const clock = (sec: number) => `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;

export default function OrderTrackingScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const reorder = useReorder();
  const { info: cafe } = useCafe();
  const [order, setOrder] = useState<OrderTracking | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Pesanan dari server (alur admin). Pesanan lama yang hanya tersimpan di HP tetap memakai tampilan simulasi.
  const [dbOrder, setDbOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<StatusHistory[]>([]);

  const loadDb = useCallback(async () => {
    try {
      const found = await fetchOrderByCode(String(id));
      setDbOrder(found);
      if (found) setHistory(await fetchHistory(found.id));
    } catch {
      // offline: pakai data terakhir
    }
  }, [id]);

  const load = useCallback(async () => {
    await loadDb();
    setOrder(await getOrderTracking(String(id)));
    setLoading(false);
  }, [id, loadDb]);

  useEffect(() => {
    load();
  }, [load]);

  const dbOrderId = dbOrder?.id;
  useEffect(() => {
    if (!dbOrderId) return;
    const channel = subscribeOrders(`track-${dbOrderId}`, loadDb, `id=eq.${dbOrderId}`);
    return () => unsubscribe(channel);
  }, [dbOrderId, loadDb]);

  const cancelDbOrder = async () => {
    if (!dbOrder) return;
    const ok = await confirmAction('Batalkan pesanan?', `${dbOrder.code} akan dibatalkan dan tidak bisa dikembalikan.`, 'Ya, batalkan');
    if (!ok) return;
    setCancelling(true);
    try {
      await cancelMyOrder(dbOrder.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } catch (error) {
      showMessage('Gagal membatalkan', orderErrorMessage(error));
    } finally {
      await loadDb();
      setCancelling(false);
    }
  };

  const live = order?.status === 'active' && now < order.readyAt;

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [live]);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    const result = await cancelOrderTracking(order.code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setOrder(result);
    setCancelling(false);
  };

  const header = (
    <View style={styles.header}>
      <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.home))}>
        <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
      </Brutal>
      <Text style={styles.headerTitle} accessibilityRole="header">Lacak pesanan</Text>
    </View>
  );

  if (loading) {
    return (
      <SunsetBackground narrow>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Senja.ink} />
        </View>
      </SunsetBackground>
    );
  }

  if (dbOrder) {
    const stopped = dbOrder.status === 'rejected' || dbOrder.status === 'cancelled';
    const heroBg = stopped ? Senja.pink : dbOrder.status === 'completed' ? Senja.lilac : Senja.orange;
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {header}
            {from && FROM_LABEL[from] && (
              <View style={styles.fromTag}>
                <Ionicons name="notifications" size={14} color={Senja.ink} />
                <Text style={styles.fromText}>{FROM_LABEL[from]}</Text>
              </View>
            )}

            <Brutal bg={heroBg} radius={18} offset={6} innerStyle={styles.hero}>
              <Text style={styles.heroCode}>{dbOrder.code}</Text>
              <Text style={styles.heroStatus} accessibilityLiveRegion="polite">{statusLabel(dbOrder.status, dbOrder.fulfillment)}</Text>
              <Text style={styles.heroMeta}>
                {FULFILLMENT_LABEL[dbOrder.fulfillment]} · {dbOrder.branch?.name ?? 'Siko Kopi'} · {PAYMENT_LABEL[dbOrder.payment_status]}
              </Text>
            </Brutal>

            {!isFinal(dbOrder.status) && !!dbOrder.queue_no && (
              <Brutal bg={Senja.cream} style={{ marginTop: 16 }} innerStyle={styles.ticket}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.billLabel}>Nomor antrean</Text>
                  <Text style={styles.queueNo}>{dbOrder.queue_no}</Text>
                  <Text style={styles.stepDesc}>
                    {dbOrder.table_no ? `Meja ${dbOrder.table_no}` : 'Tunjukkan QR ini ke barista saat mengambil.'}
                  </Text>
                  {dbOrder.pickup_at && <Text style={styles.pickup}>Diambil {dateTimeWib(dbOrder.pickup_at)}</Text>}
                </View>
                <QrCode value={dbOrder.code} size={132} />
              </Brutal>
            )}
            {!dbOrder.pickup_at && <EtaCard order={dbOrder} history={history} />}

            <Text style={styles.sectionTitle}>Status</Text>
            <OrderTimeline order={dbOrder} history={history} />

            <Brutal bg={Senja.cream} style={{ marginTop: 16 }} innerStyle={styles.bill}>
              <Text style={styles.billLabel}>Isi pesanan</Text>
              {(dbOrder.items ?? []).map((it) => (
                <View key={it.id} style={styles.line}>
                  <Text style={[styles.billSummary, { flex: 1 }]}>
                    {it.person ? `${it.person}: ` : ''}{it.quantity}x {it.product_name}
                    {Object.keys(it.customization ?? {}).length > 0 ? ` (${Object.values(it.customization).join(', ')})` : ''}
                  </Text>
                  <Text style={styles.billSummary}>{formatRupiah(it.unit_price * it.quantity)}</Text>
                </View>
              ))}
              {(dbOrder.tumbler || dbOrder.no_straw) && (
                <Text style={styles.stepDesc}>{[dbOrder.tumbler && 'Bawa tumbler', dbOrder.no_straw && 'Tanpa sedotan'].filter(Boolean).join(' · ')}</Text>
              )}
              {!!dbOrder.discount && (
                <View style={styles.line}>
                  <Text style={styles.billSummary}>{dbOrder.discount_label ?? 'Potongan'}{dbOrder.discount_label && dbOrder.tumbler ? ' + tumbler' : ''}</Text>
                  <Text style={styles.billSummary}>-{formatRupiah(dbOrder.discount)}</Text>
                </View>
              )}
              {!!dbOrder.tip && (
                <View style={styles.line}>
                  <Text style={styles.billSummary}>Tip barista</Text>
                  <Text style={styles.billSummary}>{formatRupiah(dbOrder.tip)}</Text>
                </View>
              )}
              {dbOrder.delivery_address && <Text style={styles.stepDesc}>Antar ke: {dbOrder.delivery_address}</Text>}
              <View style={styles.divider} />
              <View style={styles.line}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalLabel}>{formatRupiah(dbOrder.total)}</Text>
              </View>
            </Brutal>

            {dbOrder.status === 'completed' && (
              <Section title="Gimana rasanya?">
                <ReviewList order={dbOrder} />
              </Section>
            )}

            {history.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Riwayat</Text>
                <Brutal bg={Senja.cream} innerStyle={styles.bill}>
                  <HistoryList order={dbOrder} history={history} />
                </Brutal>
              </>
            )}

            {dbOrder.status === 'new' && (
              <Brutal bg={Senja.pink} style={{ marginTop: 16 }} innerStyle={styles.button} label={`Batalkan pesanan ${dbOrder.code}`} onPress={cancelDbOrder} disabled={cancelling}>
                {cancelling ? <ActivityIndicator color={Senja.ink} /> : <Text style={styles.buttonText}>Batalkan pesanan</Text>}
              </Brutal>
            )}
            {isFinal(dbOrder.status) && (
              <Brutal bg={Senja.yellow} style={{ marginTop: 12 }} innerStyle={styles.button} label={`Pesan lagi isi pesanan ${dbOrder.code}`} onPress={() => reorder(dbOrder)}>
                <Text style={styles.buttonText}>Pesan lagi</Text>
              </Brutal>
            )}
            <View style={styles.helpRow}>
              {cafe?.whatsapp && (
                <Btn title="Chat kasir" icon="logo-whatsapp" bg={Senja.cream} small style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${cafe.whatsapp}?text=${encodeURIComponent(`Halo Siko Kopi, saya mau tanya pesanan ${dbOrder.code}.`)}`)} />
              )}
              <Btn title="Ada masalah?" icon="help-buoy-outline" bg={Senja.cream} small style={{ flex: 1 }} onPress={() => router.push(routes.helpFor(dbOrder.code))} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  if (!order) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1, padding: 16 }} edges={['top']}>
          {header}
          <Brutal bg={Senja.lilac} innerStyle={styles.emptyBox}>
            <Ionicons name="search-outline" size={48} color={Senja.ink} />
            <Text style={styles.bigText}>Pesanan {id} nggak ketemu</Text>
            <Text style={styles.muted}>Pesanan ini tidak ada di akunmu.</Text>
          </Brutal>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  const cancelled = order.status === 'cancelled';
  const info = getOrderStage(order, now);
  const stepIndex = Math.max(0, info.stepIndex);
  const remaining = info.secondsToNext;
  const progress = info.progress;

  const heroBg = cancelled ? Senja.pink : stepIndex === 2 ? Senja.lilac : Senja.orange;
  const heroLabel = cancelled ? 'DIBATALKAN' : stepIndex === 2 ? 'SIAP DIAMBIL' : stepIndex === 1 ? 'SIAP DALAM' : 'DISEDUH DALAM';

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {header}

          {from && FROM_LABEL[from] && (
            <View style={styles.fromTag}>
              <Ionicons name="notifications" size={14} color={Senja.ink} />
              <Text style={styles.fromText}>{FROM_LABEL[from]}</Text>
            </View>
          )}

          <Brutal bg={heroBg} radius={18} offset={6} innerStyle={styles.hero}>
            <Text style={styles.heroCode}>{order.code}</Text>
            <Text style={styles.heroLabel}>{heroLabel}</Text>
            <Text style={styles.heroTime} maxFontSizeMultiplier={1.2} accessibilityLiveRegion="polite">
              {cancelled ? '--:--' : stepIndex === 2 ? 'Ambil sekarang' : clock(remaining)}
            </Text>
            {!cancelled && (
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
              </View>
            )}
          </Brutal>

          <Brutal bg={Senja.cream} style={{ marginTop: 18 }} innerStyle={styles.steps}>
            {STEPS.map((step, i) => {
              const done = !cancelled && i < stepIndex;
              const current = !cancelled && i === stepIndex;
              return (
                <View key={step.key} style={styles.stepRow}>
                  <View style={styles.stepRail}>
                    <View
                      style={[
                        styles.stepDot,
                        { backgroundColor: done ? Senja.lilac : current ? Senja.yellow : Senja.cream },
                      ]}>
                      <Ionicons name={done ? 'checkmark' : step.icon} size={18} color={Senja.ink} />
                    </View>
                    {i < STEPS.length - 1 && <View style={[styles.stepLine, done && { backgroundColor: Senja.ink }]} />}
                  </View>
                  <View style={styles.stepText}>
                    <Text style={[styles.stepTitle, !done && !current && { color: Senja.inkSoft }]}>{step.title}</Text>
                    <Text style={styles.stepDesc}>{step.desc}</Text>
                  </View>
                </View>
              );
            })}
          </Brutal>

          <Brutal bg={Senja.cream} style={{ marginTop: 16 }} innerStyle={styles.bill}>
            <Text style={styles.billLabel}>Isi pesanan</Text>
            <Text style={styles.billSummary}>{order.summary}</Text>
            <View style={styles.divider} />
            <View style={styles.line}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalLabel}>{formatRupiah(order.total)}</Text>
            </View>
          </Brutal>

          {live && (
            <Brutal bg={Senja.pink} style={{ marginTop: 16 }} innerStyle={styles.button} label={`Batalkan pesanan ${order.code}`} onPress={handleCancel} disabled={cancelling}>
              {cancelling ? <ActivityIndicator color={Senja.ink} /> : <Text style={styles.buttonText}>Batalkan pesanan</Text>}
            </Brutal>
          )}
          {cancelled && (
            <Text style={styles.note}>Notifikasi status untuk pesanan ini sudah dihentikan. Pesanan lain tidak terpengaruh.</Text>
          )}
          <Brutal bg={Senja.yellow} style={{ marginTop: 12 }} innerStyle={styles.button} onPress={() => router.dismissTo(routes.menu)}>
            <Text style={styles.buttonText}>Pesan lagi</Text>
          </Brutal>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  queueNo: { fontSize: 56, lineHeight: 62, fontWeight: '900', color: Senja.ink },
  pickup: { marginTop: 4, fontSize: 14, fontWeight: '900', color: Senja.ink },
  helpRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  content: { padding: 16, paddingBottom: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 28, fontWeight: '900', color: Senja.ink },

  fromTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: Senja.ink,
    backgroundColor: Senja.yellow,
    transform: [{ rotate: '-1.5deg' }],
  },
  fromText: { fontSize: 12, fontWeight: '900', color: Senja.ink },

  hero: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, gap: 4 },
  heroCode: { fontSize: 15, fontWeight: '900', color: Senja.ink, letterSpacing: 2 },
  heroStatus: { fontSize: 30, fontWeight: '900', color: Senja.ink, textAlign: 'center', marginTop: 4 },
  heroMeta: { fontSize: 13, fontWeight: '700', color: Senja.ink, textAlign: 'center' },
  sectionTitle: { marginTop: 18, marginBottom: 10, fontSize: 16, fontWeight: '900', color: Senja.ink },
  heroLabel: { fontSize: 13, fontWeight: '900', color: Senja.ink, letterSpacing: 1.5, marginTop: 6 },
  heroTime: { fontSize: 56, fontWeight: '900', color: Senja.ink, fontVariant: ['tabular-nums'] },
  track: {
    alignSelf: 'stretch',
    height: 16,
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.cream,
    overflow: 'hidden',
  },
  trackFill: { height: '100%', backgroundColor: Senja.ink },

  steps: { padding: 16 },
  stepRow: { flexDirection: 'row', gap: 14 },
  stepRail: { alignItems: 'center' },
  stepDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: Senja.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { width: 3, flex: 1, minHeight: 22, backgroundColor: Senja.grid },
  stepText: { flex: 1, paddingBottom: 18, paddingTop: 2 },
  stepTitle: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  stepDesc: { fontSize: 13, color: Senja.inkSoft, marginTop: 2 },

  bill: { padding: 16, gap: 6 },
  billLabel: { fontSize: 13, fontWeight: '800', color: Senja.inkSoft },
  billSummary: { fontSize: 15, fontWeight: '700', color: Senja.ink, lineHeight: 21 },
  divider: { height: 3, backgroundColor: Senja.ink, marginVertical: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  totalLabel: { fontSize: 18, fontWeight: '900', color: Senja.ink },

  emptyBox: { alignItems: 'center', gap: 10, padding: 24 },
  bigText: { fontSize: 20, fontWeight: '900', color: Senja.ink, textAlign: 'center' },
  muted: { fontSize: 14, color: Senja.inkSoft, textAlign: 'center' },
  note: { marginTop: 12, fontSize: 13, fontWeight: '700', color: Senja.inkSoft, textAlign: 'center' },

  button: { paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 17 },
});
