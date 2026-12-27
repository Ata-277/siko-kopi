import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useT } from '@/context/language';
import { isFinal, OrderStatus, statusLabel, stepsFor } from '@/lib/order-workflow';
import type { Order, StatusHistory } from '@/lib/orders-api';

const time = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const ACTION_LABEL: Record<string, string> = {
  placed: 'Pesanan dibuat',
  acknowledged: 'Dilihat kedai',
  payment_received: 'Pembayaran diterima',
  customer_cancelled: 'Dibatalkan pelanggan',
};

// Timeline status dari database: langkah sesuai metode ambil + waktu tiap perubahan.
export function OrderTimeline({ order, history }: { order: Order; history: StatusHistory[] }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const reachedAt = new Map<OrderStatus, string>();
  for (const h of history) {
    if (h.from_status !== h.to_status && !reachedAt.has(h.to_status)) reachedAt.set(h.to_status, h.created_at);
  }
  const stopped = order.status === 'rejected' || order.status === 'cancelled';
  const steps = stepsFor(order.fulfillment);
  const currentIndex = steps.indexOf(order.status);

  return (
    <Brutal bg={Senja.cream} innerStyle={styles.box}>
      {steps.map((step, i) => {
        const done = !stopped && (i < currentIndex || (i === currentIndex && isFinal(order.status)));
        const current = !stopped && i === currentIndex && !isFinal(order.status);
        const at = reachedAt.get(step);
        return (
          <View key={step} style={styles.row} accessible accessibilityLabel={t(`${statusLabel(step, order.fulfillment)}${at ? `, ${time(at)}` : ''}${current ? ', status saat ini' : ''}`)}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: done ? Senja.lilac : current ? Senja.yellow : Senja.cream }]}>
                <Ionicons name={done ? 'checkmark' : current ? 'time-outline' : 'ellipse-outline'} size={16} color={Senja.ink} />
              </View>
              {i < steps.length - 1 && <View style={[styles.line, done && { backgroundColor: Senja.ink }]} />}
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, !done && !current && { color: Senja.inkSoft }]}>{statusLabel(step, order.fulfillment)}</Text>
              {at && <Text style={styles.at}>{time(at)}</Text>}
            </View>
          </View>
        );
      })}
      {stopped && (
        <View style={styles.stopped}>
          <Ionicons name="close-circle" size={20} color={Senja.ink} />
          <Text style={styles.title}>{statusLabel(order.status, order.fulfillment)}</Text>
        </View>
      )}
    </Brutal>
  );
}

// Riwayat lengkap (audit) yang bisa dibaca: siapa, kapan, dari status apa ke apa.
export function HistoryList({ order, history }: { order: Order; history: StatusHistory[] }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.history}>
      {history.map((h) => {
        const label =
          ACTION_LABEL[h.action] ??
          `${h.from_status ? statusLabel(h.from_status, order.fulfillment) : '—'} → ${statusLabel(h.to_status, order.fulfillment)}`;
        return (
          <View key={h.id} style={styles.historyRow}>
            <Text style={styles.historyTime}>{time(h.created_at)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.historyText}>{label}</Text>
              <Text style={styles.historyActor}>
                oleh {h.actor_role === 'admin' ? 'admin' : 'pelanggan'}
                {h.details?.reason ? ` · alasan: ${h.details.reason}` : ''}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  box: { padding: 16 },
  row: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: Senja.ink, alignItems: 'center', justifyContent: 'center' },
  line: { width: 3, flex: 1, minHeight: 16, backgroundColor: Senja.grid },
  text: { flex: 1, paddingBottom: 14, paddingTop: 4 },
  title: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  at: { fontSize: 12, color: Senja.inkSoft, marginTop: 2 },
  stopped: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  history: { gap: 10 },
  historyRow: { flexDirection: 'row', gap: 10 },
  historyTime: { width: 92, fontSize: 12, fontWeight: '700', color: Senja.inkSoft },
  historyText: { fontSize: 14, fontWeight: '800', color: Senja.ink },
  historyActor: { fontSize: 12, color: Senja.inkSoft },
});
