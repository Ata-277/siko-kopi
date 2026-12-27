import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { orderErrorMessage } from '@/lib/order-workflow';
import { fetchBranchOrders, Order, subscribeOrders, unsubscribe } from '@/lib/orders-api';

// Pesanan cabang: langsung lewat Realtime, ditambah cek berkala kalau Wi-Fi kafe sempat putus.
export function useBranchOrders(sinceDays = 7, limit = 200) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [realtime, setRealtime] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setOrders(await fetchBranchOrders(sinceDays, limit));
      setError(null);
      setUpdatedAt(Date.now());
    } catch (e) {
      setError(orderErrorMessage(e));
    } finally {
      setNow(Date.now());
      setLoading(false);
    }
  }, [sinceDays, limit]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    const channel = subscribeOrders('admin', load, undefined, setRealtime);
    return () => unsubscribe(channel);
  }, [load]);
  useEffect(() => {
    const poll = setInterval(load, realtime ? 60_000 : 10_000);
    return () => clearInterval(poll);
  }, [load, realtime]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(tick);
  }, []);

  return { orders, loading, error, updatedAt, now, load };
}
export type BranchOrders = ReturnType<typeof useBranchOrders>;
