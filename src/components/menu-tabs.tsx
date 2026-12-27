import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Accent, Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { Category, CATEGORY_LABEL } from '@/data/products';

export type MenuTab = Category | 'semua';
export const TAB_COLOR: Record<MenuTab, Accent> = {
  semua: 'yellow', kopi: 'orange', non_kopi: 'pink', teh: 'lilac', makanan: 'peach', paket: 'yellow', merch: 'cream',
};

// Mode gelap: judul dan bingkai tiap jenis memakai warna pembatasnya. Mode terang tetap hitam di atas kertas.
export function useKindColor() {
  const { ink } = usePalette();
  const dark = useThemeMode() === 'dark';
  return (tab: MenuTab) => (dark ? Fixed[TAB_COLOR[tab]] : ink);
}

// Pembatas buku menu: tiap jenis punya warnanya sendiri, yang dibuka terangkat dan menyatu dengan halamannya.
export default function MenuTabs({ tabs, current, onChange }: { tabs: MenuTab[]; current: MenuTab; onChange: (tab: MenuTab) => void }) {
  const styles = useStyles(makeStyles);
  // Pembatas yang dibuka selalu terlihat utuh, dengan sedikit tetangga kirinya.
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const left = useRef(new Map<MenuTab, number>());
  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, (left.current.get(current) ?? 0) - 48), animated: true });
  }, [current]);
  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
      {tabs.map((tab) => <Tab key={tab} tab={tab} active={tab === current} onPress={() => onChange(tab)} onLeft={(x) => left.current.set(tab, x)} />)}
    </ScrollView>
  );
}

function Tab({ tab, active, onPress, onLeft }: { tab: MenuTab; active: boolean; onPress: () => void; onLeft: (x: number) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const lift = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    lift.value = withTiming(active ? 1 : 0, { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [active, lift]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - lift.value) * SUNK }] }));
  return (
    <Pressable onPress={onPress} onLayout={(e) => onLeft(e.nativeEvent.layout.x)} style={styles.target} accessibilityRole="tab" aria-selected={active}>
      <Animated.View style={[styles.tab, { backgroundColor: Senja[TAB_COLOR[tab]] }, style]}>
        <Text style={[styles.text, active && { fontWeight: '900' }]} numberOfLines={1}>{tab === 'semua' ? 'Semua' : CATEGORY_LABEL[tab]}</Text>
      </Animated.View>
      {/* Tepi halaman: menutup kaki pembatas yang tidak dibuka. */}
      {!active && <View style={styles.edge} />}
    </Pressable>
  );
}

const SUNK = 8;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  // Pembatas menindih garis tepi halaman di bawahnya.
  scroll: { flexGrow: 0, marginBottom: -3, zIndex: 1 },
  tabs: { flexGrow: 1, gap: 6, paddingHorizontal: 14 },
  target: { height: 50, overflow: 'hidden' },
  tab: { height: 60, paddingTop: 11, paddingHorizontal: 15, borderTopLeftRadius: 12, borderTopRightRadius: 12, borderWidth: 3, borderColor: Senja.ink },
  text: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: Senja.ink },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: Senja.ink },
});
