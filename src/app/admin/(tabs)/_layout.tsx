import { Tabs, usePathname } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';

import TicketBar, { TicketItem } from '@/components/ticket-bar';
import { Fixed } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { fetchTodoCounts } from '@/lib/admin-api';
import { subscribeOrders, unsubscribe } from '@/lib/orders-api';

function AdminTabBar() {
  const { isOwner } = useAuth();
  const pathname = usePathname();
  const [count, setCount] = useState({ orders: 0, cafe: 0 });
  const load = useCallback(() => {
    fetchTodoCounts().then(setCount).catch(() => {});
  }, []);

  // Dihitung ulang tiap pindah tab: setelah dibalas atau dijawab, angkanya langsung turun.
  useEffect(load, [load, pathname]);
  useEffect(() => {
    const channel = subscribeOrders('admin-badge', load);
    const timer = setInterval(load, 60_000);
    return () => {
      unsubscribe(channel);
      clearInterval(timer);
    };
  }, [load]);

  const tabs: TicketItem[] = [
    { path: '/admin', label: 'Pesanan', icon: 'receipt', paper: Fixed.orange, badge: count.orders, badgeLabel: 'menunggu konfirmasi' },
    { path: '/admin/menu', label: 'Menu', icon: 'book', paper: Fixed.pink },
    { path: '/admin/kafe', label: 'Kafe', icon: 'storefront', paper: Fixed.lilac, badge: count.cafe, badgeLabel: 'perlu dijawab' },
    { path: '/admin/profil', label: 'Lainnya', icon: 'grid', paper: Fixed.peach },
  ];
  // Omzet hanya untuk owner.
  if (isOwner) tabs.unshift({ path: '/admin/ringkasan', label: 'Ringkasan', icon: 'bar-chart', paper: Fixed.yellow });
  return <TicketBar tabs={tabs} />;
}

// Tombol kembali HP mengikuti tab yang terakhir dibuka; bawaannya ke tab pertama, padahal itu bisa Ringkasan.
export default function AdminTabsLayout() {
  return (
    <Tabs backBehavior="history" screenOptions={{ headerShown: false }} tabBar={() => <AdminTabBar />}>
      <Tabs.Screen name="ringkasan" />
      <Tabs.Screen name="index" />
      <Tabs.Screen name="menu" />
      <Tabs.Screen name="kafe" />
      <Tabs.Screen name="profil" />
    </Tabs>
  );
}
