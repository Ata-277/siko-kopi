import { Ionicons } from '@expo/vector-icons';
import { router, Tabs, usePathname } from 'expo-router';
import React from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import { Img, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';

type Path = '/' | '/menu' | '/user' | '/order' | '/favorite';
type NavItem = { key: string; path: Path; icon?: ImageSourcePropType };

// Urutan seperti nav_item.xml: 2 ikon, tombol keranjang di tengah, 2 ikon
const LEFT: NavItem[] = [
  { key: 'home', path: '/', icon: Img.home },
  { key: 'menu', path: '/menu', icon: Img.card },
];
const RIGHT: NavItem[] = [
  { key: 'profile', path: '/user', icon: Img.profile },
  { key: 'favorite', path: '/favorite' }, // ikon hati dari Ionicons
];

// Tab bar sendiri. Pindah halaman pakai router dari expo-router,
// bukan props navigation (props itu kosong di web dan bikin error)
function CoffeeTabBar() {
  const { totalItems } = useCart();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const renderItem = (item: NavItem) => {
    const active = pathname === item.path;
    return (
      <Pressable key={item.key} style={styles.item} onPress={() => router.navigate(item.path)}>
        <View style={[styles.iconWrap, active && styles.iconActive]}>
          {item.icon ? (
            <Image source={item.icon} style={styles.icon} resizeMode="contain" />
          ) : (
            <Ionicons name="heart" size={24} color={Senja.ink} />
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <View style={styles.row}>
        {LEFT.map(renderItem)}
        <View style={styles.item} />
        {RIGHT.map(renderItem)}
      </View>

      {/* Tombol keranjang di tengah */}
      <Brutal
        bg={Senja.orange}
        radius={18}
        style={styles.fab}
        innerStyle={styles.fabInner}
        onPress={() => router.navigate('/order')}>
        <Image source={Img.cart} style={styles.fabIcon} resizeMode="contain" />
        {totalItems > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{totalItems}</Text>
          </View>
        )}
      </Brutal>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <CoffeeTabBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="menu" />
      <Tabs.Screen name="order" />
      <Tabs.Screen name="user" />
      <Tabs.Screen name="favorite" />
      <Tabs.Screen name="Dummy" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: Senja.yellow, borderTopWidth: Senja.border, borderColor: Senja.ink },
  row: { flexDirection: 'row', height: 64, width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { padding: 11, borderRadius: 10, borderWidth: 2, borderColor: 'transparent' },
  iconActive: { backgroundColor: Senja.pink, borderColor: Senja.ink },
  icon: { width: 22, height: 22, tintColor: Senja.ink },
  fab: { position: 'absolute', top: -30, left: '50%', marginLeft: -32, width: 64, height: 64 },
  fabInner: { alignItems: 'center', justifyContent: 'center' },
  fabIcon: { width: 26, height: 26, tintColor: Senja.ink },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: Senja.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: Senja.yellow, fontSize: 11, fontWeight: '900' },
});
