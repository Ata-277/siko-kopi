import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import { HistoryList, OrderTimeline } from '@/components/order-timeline';
import SunsetBackground from '@/components/sunset-background';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { confirmAction } from '@/lib/confirm';
import {
  actionLabel,
  allowedTransitions,
  FULFILLMENT_LABEL,
  needsReason,
  orderErrorMessage,
  OrderStatus,
  PAYMENT_LABEL,
  statusLabel,
} from '@/lib/order-workflow';
import {
  adminAcknowledge,
  adminTransition,
  fetchHistory,
  fetchOrderById,
  Order,
  StatusHistory,
  subscribeOrders,
  unsubscribe,
} from '@/lib/orders-api';
import { specialNotes } from '@/lib/order-notes';
import { routes } from '@/lib/routes';

function AdminOrderDetail() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Number(id);
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<StatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  // Aksi yang butuh alasan (tolak/batal) menampilkan isian dulu.
  const [reasonFor, setReasonFor] = useState<OrderStatus | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      const found = await fetchOrderById(orderId);
      setOrder(found);
      if (found) setHistory(await fetchHistory(found.id));
    } catch (e) {
      setMessage({ text: orderErrorMessage(e), ok: false });
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load().then(() => {
      // Membuka pesanan baru = "sudah dilihat" (pindah ke Menunggu konfirmasi). Dicatat di audit.
      adminAcknowledge(orderId).catch(() => {});
    });
    const channel = subscribeOrders(`admin-order-${orderId}`, load, `id=eq.${orderId}`);
    return () => unsubscribe(channel);
  }, [orderId, load]);

  const run = async (to: OrderStatus, why?: string) => {
    if (!order) return;
    // Pesanan dibayar di kasir/kurir; server mencatatnya lunas saat status menjadi selesai.
    const payNote = to === 'completed' && order.payment_status === 'unpaid' ? ` Pastikan uang ${formatRupiah(order.total)} sudah diterima.` : '';
    const ok = await confirmAction(
      `${actionLabel(to, order.fulfillment)}?`,
      `${order.code}: ${statusLabel(order.status, order.fulfillment)} → ${statusLabel(to, order.fulfillment)}. Pelanggan akan langsung diberi tahu.${payNote}`,
      actionLabel(to, order.fulfillment)
    );
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      // Status yang sedang dilihat dikirim ke server: kalau sudah diubah admin lain, server menolak.
      await adminTransition(order.id, order.status, to, why);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMessage({ text: `Status diubah: ${statusLabel(to, order.fulfillment)}. Pelanggan sudah diberi tahu.`, ok: true });
      setReasonFor(null);
      setReason('');
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setMessage({ text: orderErrorMessage(e), ok: false });
    } finally {
      await load();
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.admin))}>
        <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
      </Brutal>
      <Text style={styles.headerTitle} accessibilityRole="header">{order?.queue_no ? `#${order.queue_no} · ` : ''}{order?.code ?? 'Pesanan'}</Text>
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

  if (!order) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1, padding: 16 }} edges={['top']}>
          {header}
          <Brutal bg={Senja.lilac} innerStyle={styles.section}>
            <Text style={styles.title}>Pesanan tidak ditemukan</Text>
            <Text style={styles.muted}>Pesanan ini tidak ada atau milik cabang yang tidak kamu kelola.</Text>
          </Brutal>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  const actions = allowedTransitions(order.fulfillment, order.status);
  const primary = actions.filter((a) => !needsReason(a));
  const negative = actions.filter((a) => needsReason(a));
  const stopped = order.status === 'rejected' || order.status === 'cancelled';

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {header}

          <Brutal bg={stopped ? Senja.pink : Senja.orange} radius={16} offset={5} innerStyle={styles.hero}>
            <Text style={styles.heroStatus} accessibilityLiveRegion="polite">{statusLabel(order.status, order.fulfillment)}</Text>
            <Text style={styles.heroMeta}>
              {FULFILLMENT_LABEL[order.fulfillment]} · {order.branch?.name ?? '-'} · {new Date(order.created_at).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
            </Text>
          </Brutal>

          {message && (
            <View style={[styles.message, { backgroundColor: message.ok ? Senja.lilac : Senja.pink }]} accessibilityRole="alert">
              <Ionicons name={message.ok ? 'checkmark-circle' : 'alert-circle'} size={18} color={Senja.ink} />
              <Text style={styles.messageText}>{message.text}</Text>
            </View>
          )}

          {/* Aksi admin: hanya transisi yang sah untuk status & metode ini. Server memvalidasi ulang. */}
          {primary.map((to) => (
            <Brutal key={to} bg={Senja.yellow} style={{ marginTop: 12 }} innerStyle={styles.button} label={actionLabel(to, order.fulfillment)} onPress={() => run(to)} disabled={busy}>
              {busy ? <ActivityIndicator color={Senja.ink} /> : <Text style={styles.buttonText}>{actionLabel(to, order.fulfillment)}</Text>}
            </Brutal>
          ))}
          {negative.map((to) =>
            reasonFor === to ? (
              <Brutal key={to} bg={Senja.cream} style={{ marginTop: 12 }} innerStyle={styles.section}>
                <Text style={styles.label}>Alasan {actionLabel(to, order.fulfillment).toLowerCase()} (dikirim ke pelanggan)</Text>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Contoh: stok susu habis"
                  placeholderTextColor={Senja.inkSoft}
                  style={styles.input}
                  maxLength={200}
                  accessibilityLabel="Alasan"
                  autoFocus
                />
                <View style={styles.row}>
                  <Brutal bg={Senja.cream} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => { setReasonFor(null); setReason(''); }}>
                    <Text style={styles.buttonText}>Batal</Text>
                  </Brutal>
                  <Brutal bg={Senja.pink} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => run(to, reason)} disabled={busy || reason.trim().length < 3}>
                    <Text style={styles.buttonText}>{actionLabel(to, order.fulfillment)}</Text>
                  </Brutal>
                </View>
              </Brutal>
            ) : (
              <Brutal key={to} bg={Senja.pink} style={{ marginTop: 12 }} innerStyle={styles.button} label={actionLabel(to, order.fulfillment)} onPress={() => setReasonFor(to)} disabled={busy}>
                <Text style={styles.buttonText}>{actionLabel(to, order.fulfillment)}</Text>
              </Brutal>
            )
          )}

          <Text style={styles.sectionTitle}>Pelanggan</Text>
          <Brutal bg={Senja.cream} innerStyle={styles.section}>
            <Text style={styles.title}>{order.customer_name ?? 'Pelanggan'}</Text>
            {order.delivery_address && <Text style={styles.muted}>Antar ke: {order.delivery_address}</Text>}
            {specialNotes(order) !== '' && <Text style={styles.title}>{specialNotes(order)}</Text>}
            {order.note && <Text style={styles.muted}>Catatan: {order.note}</Text>}
            <Text style={styles.muted}>Pembayaran: {PAYMENT_LABEL[order.payment_status]}</Text>
          </Brutal>

          <Text style={styles.sectionTitle}>Pesanan</Text>
          <Brutal bg={Senja.cream} innerStyle={styles.section}>
            {(order.items ?? []).map((it) => (
              <View key={it.id} style={styles.line}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{it.quantity}x {it.product_name}</Text>
                  {it.person && <Text style={styles.muted}>Untuk: {it.person}</Text>}
                  {Object.entries(it.customization ?? {}).map(([k, v]) => (
                    <Text key={k} style={styles.muted}>{k}: {v}</Text>
                  ))}
                </View>
                <Text style={styles.itemName}>{formatRupiah(it.unit_price * it.quantity)}</Text>
              </View>
            ))}
            <View style={styles.divider} />
            {!!order.discount && (
              <View style={styles.line}>
                <Text style={styles.muted}>{order.discount_label ?? 'Potongan tumbler'}{order.discount_label && order.tumbler ? ' + tumbler' : ''}</Text>
                <Text style={styles.muted}>-{formatRupiah(order.discount)}</Text>
              </View>
            )}
            {!!order.tip && (
              <View style={styles.line}>
                <Text style={styles.muted}>Tip barista</Text>
                <Text style={styles.muted}>{formatRupiah(order.tip)}</Text>
              </View>
            )}
            <View style={styles.line}>
              <Text style={styles.total}>Total</Text>
              <Text style={styles.total}>{formatRupiah(order.total)}</Text>
            </View>
          </Brutal>

          <Text style={styles.sectionTitle}>Status</Text>
          <OrderTimeline order={order} history={history} />

          <Text style={styles.sectionTitle}>Riwayat & audit</Text>
          <Brutal bg={Senja.cream} innerStyle={styles.section}>
            <HistoryList order={order} history={history} />
          </Brutal>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

export default function AdminOrderScreen() {
  return <AdminOrderDetail />;
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  content: { padding: 16, paddingBottom: 60 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 26, fontWeight: '900', color: Senja.ink },
  hero: { padding: 18, alignItems: 'center', gap: 4 },
  heroStatus: { fontSize: 28, fontWeight: '900', color: Senja.ink, textAlign: 'center' },
  heroMeta: { fontSize: 13, fontWeight: '700', color: Senja.ink, textAlign: 'center' },
  message: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, marginTop: 12, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink },
  messageText: { flex: 1, fontSize: 14, fontWeight: '800', color: Senja.ink },
  button: { minHeight: 52, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  sectionTitle: { marginTop: 20, marginBottom: 10, fontSize: 16, fontWeight: '900', color: Senja.ink },
  section: { padding: 14, gap: 6 },
  title: { fontSize: 17, fontWeight: '900', color: Senja.ink },
  label: { fontSize: 14, fontWeight: '800', color: Senja.ink },
  muted: { fontSize: 13, color: Senja.inkSoft },
  input: { height: 48, paddingHorizontal: 12, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.field, fontSize: 15, color: Senja.ink },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  itemName: { fontSize: 15, fontWeight: '800', color: Senja.ink },
  divider: { height: 3, backgroundColor: Senja.ink, marginVertical: 6 },
  total: { fontSize: 18, fontWeight: '900', color: Senja.ink },
});
