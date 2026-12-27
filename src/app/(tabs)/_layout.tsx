import { Tabs } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import CartStrip from '@/components/cart-strip';
import TabBar from '@/components/tab-bar';
import { useCart } from '@/context/cart-context';
import { isRunning } from '@/lib/order-workflow';

function CoffeeTabBar() {
  const { orders } = useCart();
  const now = Date.now();
  return (
    <View>
      <CartStrip />
      <TabBar
        tabs={[
          { path: '/', label: 'Beranda', icon: 'home' },
          { path: '/menu', label: 'Menu', icon: 'book' },
          { path: '/pesanan', label: 'Pesanan', icon: 'receipt', badge: orders.filter((o) => isRunning(o, now)).length, badgeLabel: 'aktif' },
          { path: '/hadiah', label: 'Hadiah', icon: 'gift' },
          { path: '/user', label: 'Profil', icon: 'person' },
        ]}
      />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <CoffeeTabBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="menu" />
      <Tabs.Screen name="pesanan" />
      <Tabs.Screen name="hadiah" />
      <Tabs.Screen name="user" />
      <Tabs.Screen name="Dummy" options={{ href: null }} />
    </Tabs>
  );
}
