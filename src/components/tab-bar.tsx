import { Ionicons } from '@expo/vector-icons';
import { Href, router, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import type { IconName } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Metric, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useT } from '@/context/language';

export interface TabItem {
  path: string;
  label: string;
  // Versi "-outline" dipakai saat tab tidak aktif.
  icon: IconName;
  badge?: number;
  // Dibaca pembaca layar setelah angkanya, misalnya "2 aktif".
  badgeLabel?: string;
}

// Bar bawah pelanggan: sebuah meja kasir. Gelas berdiri di tab yang dibuka,
// dan digeser di atas meja saat pindah tab. Nama tab ada di sisi depan meja.
export default function TabBar({ tabs }: { tabs: TabItem[] }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const t = useT();
  const [width, setWidth] = useState(0);
  const current = tabs.findIndex((tab) => tab.path === pathname);
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <View style={styles.front} />
      <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && current >= 0 && <Cup index={current} part={width / tabs.length} />}
        {tabs.map(({ path, label, icon, badge = 0, badgeLabel }, i) => {
          const active = i === current;
          return (
            <Pressable
              key={path}
              style={styles.item}
              onPress={() => router.navigate(path as Href)}
              accessibilityRole="tab"
              accessibilityLabel={badge ? `${t(label)}, ${t(`${badge} ${badgeLabel}`)}` : t(label)}
              aria-selected={active}>
              {({ pressed }) => (
                <>
                  <View style={[styles.icon, pressed && { transform: [{ translateY: 2 }] }]}>
                    <Ionicons name={active ? icon : (`${icon}-outline` as IconName)} size={22} color={active ? Fixed.ink : Senja.ink} />
                    {badge > 0 && <Badge count={badge} />}
                  </View>
                  <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Cup({ index, part }: { index: number; part: number }) {
  const x = useSharedValue(index);
  const lean = useSharedValue(0);
  const last = useRef(index);
  useEffect(() => {
    if (last.current === index) return;
    const direction = Math.sign(index - last.current);
    last.current = index;
    x.value = withTiming(index, { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    // Bibir gelas tertinggal saat didorong, lalu tegak lagi.
    lean.value = withSequence(withTiming(-14 * direction, { duration: Motion.duration.press, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), withSpring(0, Motion.springSoft));
  }, [index, x, lean]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (x.value + 0.5) * part - CUP / 2 }, { rotate: `${lean.value}deg` }] }), [part]);
  return (
    <Animated.View style={[cup.box, style]} pointerEvents="none">
      <View style={cup.handle}><View style={cup.handleFill}><View style={cup.hole} /></View></View>
      <View style={cup.body} />
    </Animated.View>
  );
}

// "Meletup" tiap angkanya berubah.
export function Badge({ count }: { count: number }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = 0.5;
    scale.value = withSpring(1, Motion.springSoft);
  }, [count, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[cup.badge, pop]} pointerEvents="none">
      <Text raw style={cup.badgeText} maxFontSizeMultiplier={1}>{count > 99 ? '99+' : count}</Text>
    </Animated.View>
  );
}

const CUP = 46;
// Tinggi permukaan meja dari tepi atas bar.
const TABLE = 46;
const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;

// Gelas dan angka tidak ikut tema, sama seperti gelas di layar masuk.
const cup = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: TABLE - 33, width: CUP, height: 36, transformOrigin: 'bottom' },
  body: { flex: 1, borderRadius: 5, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, backgroundColor: Fixed.cream, ...outline },
  handle: { position: 'absolute', right: -12, top: 4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Fixed.ink },
  handleFill: { flex: 1, borderRadius: 9, borderWidth: 4, borderColor: Fixed.cream },
  hole: { flex: 1, borderRadius: 5, borderWidth: 2, borderColor: Fixed.ink },
  badge: { position: 'absolute', top: -9, right: 1, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.pink, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, lineHeight: 15, fontWeight: '900', color: Fixed.ink },
});

const makeStyles = (Senja: Palette) => StyleSheet.create({
  bar: { backgroundColor: Senja.bar, borderTopWidth: Metric.border, borderColor: Senja.ink },
  front: { position: 'absolute', left: 0, right: 0, top: TABLE, bottom: 0, borderTopWidth: Metric.border, borderColor: Senja.ink, backgroundColor: Senja.cream },
  row: { flexDirection: 'row', height: 72, width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { flex: 1, alignItems: 'center' },
  icon: { width: 48, height: 32, marginTop: 13, alignItems: 'center', justifyContent: 'center' },
  label: { marginTop: 7, fontSize: 12, lineHeight: 16, fontWeight: '700', color: Senja.ink },
  labelActive: { fontWeight: '900' },
});
