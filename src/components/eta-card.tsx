import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { cancelEtaReminder, scheduleEtaReminder } from '@/lib/notifications';
import { ETA_IS_TEST_MODE, estimateFinish, isFinal } from '@/lib/order-workflow';
import type { Order, StatusHistory } from '@/lib/orders-api';

const pad2 = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
};

// Kartu "Perkiraan selesai": hitung mundur langsung, ikut berubah tiap admin mengubah status.
export default function EtaCard({ order, history }: { order: Order; history: StatusHistory[] }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [now, setNow] = useState(Date.now());

  const since = (() => {
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (h.to_status === order.status && h.from_status !== h.to_status) return new Date(h.created_at).getTime();
    }
    return new Date(order.created_at).getTime();
  })();
  const itemCount = (order.items ?? []).reduce((n, it) => n + it.quantity, 0) || 1;
  const eta = estimateFinish(order, itemCount, since, now);
  const running = !!eta && eta.remainingMs > 0;

  // Pengingat lokal terjadwal di waktu perkiraan selesai; dijadwalkan ulang tiap status berubah.
  const finishAtOnStatus = eta?.finishAt;
  useEffect(() => {
    if (isFinal(order.status)) {
      cancelEtaReminder(order.id);
    } else if (finishAtOnStatus) {
      scheduleEtaReminder(order, finishAtOnStatus);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id, order.status, since]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  if (!eta) return null;

  const finish = new Date(eta.finishAt).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    ...(ETA_IS_TEST_MODE ? { second: '2-digit' } : {}),
  });

  return (
    <Brutal bg={Senja.yellow} style={{ marginTop: 16 }} innerStyle={styles.box}>
      <View style={styles.row}>
        <Ionicons name="timer-outline" size={22} color={Senja.ink} />
        <Text style={styles.label}>Perkiraan selesai</Text>
      </View>
      <Text style={styles.time} accessibilityLiveRegion="polite" accessibilityLabel={running ? `Sisa ${clock(eta.remainingMs)}` : 'Sebentar lagi'}>
        {running ? clock(eta.remainingMs) : 'Sebentar lagi'}
      </Text>
      <Text style={styles.sub}>
        {running ? `sekitar pukul ${finish}` : 'Barista butuh sedikit waktu tambahan'}
        {ETA_IS_TEST_MODE ? ' · mode uji: 1 menit = 1 detik' : ''}
      </Text>
    </Brutal>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  box: { padding: 16, alignItems: 'center', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 14, fontWeight: '900', color: Senja.ink },
  time: { fontSize: 44, fontWeight: '900', color: Senja.ink, fontVariant: ['tabular-nums'] },
  sub: { fontSize: 12, fontWeight: '700', color: Senja.inkSoft, textAlign: 'center' },
});
