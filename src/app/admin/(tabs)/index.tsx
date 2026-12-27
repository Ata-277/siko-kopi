import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import BarCounter from '@/components/admin-orders/counter';
import OrderList from '@/components/admin-orders/list';
import BarQueue from '@/components/admin-orders/queue';
import { AuthTabs } from '@/components/auth-form';
import Bump from '@/components/bump';
import Skeleton from '@/components/skeleton';
import { Btn, Muted, Notice, Screen } from '@/components/ui';
import { Palette, STAGE } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { useBranchOrders } from '@/hooks/use-branch-orders';
import { BarGroup, barQueue } from '@/lib/bar-queue';
import { clockWib } from '@/lib/cafe-time';
import type { Bucket } from '@/lib/order-workflow';
import { routes } from '@/lib/routes';

const VIEWS = { queue: 'Antrean bar', active: 'Semua', history: 'Riwayat' };
type ViewKey = keyof typeof VIEWS;
const KEYS = Object.keys(VIEWS) as ViewKey[];

export default function AdminOrdersScreen() {
  const styles = useStyles(makeStyles);
  const params = useLocalSearchParams<{ bucket?: string }>();
  const [view, setView] = useState<ViewKey>('queue');
  // Tahap yang dipilih di meja bar. Begitu tahapnya kosong, semuanya tampil lagi.
  const [picked, setPicked] = useState<BarGroup | null>(null);
  // Kelompok yang dibuka saat datang dari "pesanan lama".
  const [bucket, setBucket] = useState<Bucket>();
  const data = useBranchOrders();
  const groups = barQueue(data.orders, data.now);
  const only = groups.some((g) => g.key === picked) ? picked : null;

  // Dari notifikasi pesanan baru: antrean bar menaruh yang menunggu konfirmasi paling atas.
  useEffect(() => {
    if (params.bucket !== 'new') return;
    setView('queue');
    setPicked(null);
  }, [params.bucket]);

  const open = (to: ViewKey, at?: Bucket) => {
    setBucket(at);
    setView(to);
  };
  const ready = data.updatedAt !== null;

  return (
    <Screen
      title="Pesanan"
      back={false}
      onRefresh={data.load}
      right={<Btn title="Scan" icon="qr-code-outline" bg={STAGE.done} small label="Scan QR pesanan pelanggan" onPress={() => router.push(routes.adminScan)} />}
      sticky={ready && view === 'queue' && <BarCounter groups={groups} only={only} onOnly={setPicked} />}
      top={
        <>
          {data.error ? (
            <Notice text={`${data.error} Mencoba lagi otomatis.`} />
          ) : (
            <View style={styles.connection}>
              <Bump on={data.updatedAt ?? 0}><View style={[styles.dot, ready && styles.dotOn]} /></Bump>
              <Muted>{ready ? `Tersambung, diperbarui ${clockWib(data.updatedAt!)}` : 'Menyambungkan…'}</Muted>
            </View>
          )}
          <View style={styles.tabs}><AuthTabs small labels={KEYS.map((k) => VIEWS[k])} index={KEYS.indexOf(view)} onChange={(i) => open(KEYS[i])} /></View>
        </>
      }>
      {data.loading ? (
        <View accessible accessibilityLabel="Memuat pesanan" accessibilityLiveRegion="polite">
          <Skeleton style={{ height: 88 }} />
          {[210, 170].map((height) => <Skeleton key={height} style={{ height, marginTop: 18 }} />)}
        </View>
      ) : !ready ? (
        <Btn title="Coba lagi" icon="refresh" onPress={data.load} />
      ) : view === 'queue' ? (
        <BarQueue data={data} groups={groups} only={only} onShowOld={(at) => open('active', at)} />
      ) : (
        <OrderList key={view} mode={view} data={data} start={bucket} />
      )}
    </Screen>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  connection: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: Senja.ink },
  dotOn: { backgroundColor: STAGE.ready },
  tabs: { marginBottom: 14 },
});
