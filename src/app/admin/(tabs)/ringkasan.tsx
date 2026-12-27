import { Redirect, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import AdminReportReminder from '@/components/admin-report-reminder';
import AdminSummary, { Range } from '@/components/admin-summary';
import AdminTodo from '@/components/admin-todo';
import AdminTopMenu from '@/components/admin-top-menu';
import HourChart from '@/components/hour-chart';
import Skeleton from '@/components/skeleton';
import { Btn, Notice, Screen, Section } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useProducts } from '@/context/products-context';
import { startOfDay } from '@/lib/cafe-time';
import { orderErrorMessage } from '@/lib/order-workflow';
import { fetchBranchOrders, Order } from '@/lib/orders-api';
import { routes } from '@/lib/routes';
import { ordersByHour, salesSince } from '@/lib/summary';

const WEEK = 7 * 24 * 60 * 60 * 1000;

// Khusus owner. Database juga tidak memberi staff data yang cukup untuk menghitung omzet.
export default function AdminSummaryScreen() {
  const { isOwner } = useAuth();
  const { reload } = useProducts();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState<Range>('today');

  const load = useCallback(async () => {
    // Stok bisa diubah staff dari HP lain.
    reload();
    try {
      // shortcut: 1.000 pesanan per 7 hari (batas Supabase); hitung di database kalau kafenya lebih ramai dari itu.
      setOrders(await fetchBranchOrders(7, 1000));
      setError('');
    } catch (e) {
      setError(orderErrorMessage(e));
    }
  }, [reload]);
  useFocusEffect(
    useCallback(() => {
      if (isOwner) load();
    }, [load, isOwner])
  );

  const bars = useMemo(() => ordersByHour(orders ?? [], Date.now()), [orders]);
  const sales = useMemo(() => salesSince(orders ?? [], range === 'today' ? startOfDay(Date.now()) : Date.now() - WEEK), [orders, range]);

  if (!isOwner) return <Redirect href={routes.admin} />;
  return (
    <Screen title="Ringkasan" back={false} onRefresh={load} staged>
      {!!error && <Notice text={error} />}
      {!orders && !!error && <Btn title="Coba lagi" icon="refresh" onPress={() => { setError(''); load(); }} />}
      {!orders && !error && (
        <View accessible accessibilityLabel="Memuat ringkasan" accessibilityLiveRegion="polite">
          <Skeleton style={{ height: 176 }} />
          <Skeleton style={{ height: 150, marginTop: 6, marginHorizontal: 12 }} />
          <Skeleton style={{ width: '45%', height: 22, marginTop: 40 }} />
          <Skeleton style={{ height: 60, marginTop: 12 }} />
        </View>
      )}
      {orders && <AdminSummary sales={sales} range={range} onRange={setRange} />}
      {orders && <AdminTodo orders={orders} />}
      {orders && <Section title="Pesanan per jam hari ini"><HourChart bars={bars} /></Section>}
      {orders && <Section title={range === 'today' ? 'Menu terjual hari ini' : 'Menu terjual 7 hari terakhir'}><AdminTopMenu menu={sales.menu} /></Section>}
      {orders && <AdminReportReminder />}
    </Screen>
  );
}
