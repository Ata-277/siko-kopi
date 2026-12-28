import { Ionicons } from '@expo/vector-icons';
import { Href, router, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, TabItem } from '@/components/tab-bar';
import type { IconName } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Metric, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { useStyles, useThemeMode } from '@/context/theme';

// paper = warna struknya di mode gelap. Di mode terang semua struk putih, karena barnya sendiri sudah kuning.
export interface TicketItem extends TabItem { paper: string }

const TOOTH = 10;
const TEETH = Array.from({ length: 10 }, (_, i) => i);

// Bar bawah admin: rel struk di sisi barista. Tab yang dibuka = struk yang dijepit di rel, dan digeser saat pindah tab.
// Bar pelanggan (tab-bar) adalah meja yang sama dilihat dari depan.
export default function TicketBar({ tabs }: { tabs: TicketItem[] }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [width, setWidth] = useState(0);
  const found = tabs.findIndex((tab) => tab.path === pathname);
  // Halaman di atas tab (detail pesanan, shift): struknya tetap di tab terakhir.
  const [shown, setShown] = useState(Math.max(0, found));
  if (found >= 0 && found !== shown) setShown(found);
  const x = useSharedValue(shown);
  useEffect(() => {
    x.value = withTiming(shown, { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [shown, x]);
  // Dijepit sekali saat admin dibuka: jatuh dari balik rel.
  const drop = useSharedValue(0);
  useEffect(() => {
    drop.value = withDelay(60, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [drop]);
  const part = width / tabs.length;
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <View style={styles.row} accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.hanging} pointerEvents="none">
          {width > 0 && <Ticket x={x} drop={drop} index={shown} part={part} papers={tabs.map((tab) => tab.paper)} />}
        </View>
        {tabs.map((tab, i) => <Tab key={tab.path} tab={tab} index={i} active={i === found} x={x} drop={drop} part={part} />)}
      </View>
      <View style={styles.rail} pointerEvents="none"><View style={styles.shine} /></View>
    </View>
  );
}

function Tab({ tab: { path, label, icon, badge = 0, badgeLabel }, index, active, x, drop, part }: { tab: TicketItem; index: number; active: boolean; x: SharedValue<number>; drop: SharedValue<number>; part: number }) {
  const styles = useStyles(makeStyles);
  const dark = useThemeMode() === 'dark';
  const t = useT();
  const press = useSharedValue(0);
  const ring = useSharedValue(0);
  // Ada yang baru masuk: ikonnya bergoyang sekali. Angka yang turun tidak perlu memanggil siapa pun.
  const last = useRef(0);
  useEffect(() => {
    if (badge > last.current) {
      const leg = (deg: number) => withTiming(deg, { duration: 80, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion });
      ring.value = withSequence(leg(-16), leg(14), leg(-9), leg(5), leg(0));
    }
    last.current = badge;
  }, [badge, ring]);
  // Warna ikon dan tulisan mengikuti letak struknya, bukan tabnya, jadi tidak pernah gelap di atas bar gelap.
  const inkOff = dark ? Fixed.cream : Fixed.ink;
  const box = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.14 }, { rotate: `${ring.value}deg` }] }));
  // 1 = struknya tepat di belakang tab ini.
  const covered = useDerivedValue(() => Math.max(0, 1 - Math.abs(x.value - index)) * Math.min(1, drop.value), [index]);
  const on = useAnimatedStyle(() => ({ opacity: covered.value }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - covered.value }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(covered.value, [0, 1], [inkOff, Fixed.ink]) }), [inkOff]);
  return (
    <Pressable
      style={styles.item}
      onPress={() => router.navigate(path as Href)}
      onPressIn={() => { press.value = withSpring(1, Motion.springPress); }}
      onPressOut={() => { press.value = withSpring(0, Motion.springPress); }}
      accessibilityRole="tab"
      accessibilityLabel={badge ? `${t(label)}, ${t(`${badge} ${badgeLabel}`)}` : t(label)}
      aria-selected={active}>
      <Animated.View style={[styles.icon, box]}>
        <Animated.View style={off}><Ionicons name={`${icon}-outline` as IconName} size={22} color={inkOff} /></Animated.View>
        <Animated.View style={[styles.filled, on]}><Ionicons name={icon} size={22} color={Fixed.ink} /></Animated.View>
        {badge > 0 && <Badge count={badge} />}
      </Animated.View>
      <Animated.Text style={[styles.label, part < 76 && styles.labelNarrow, part < 66 && styles.labelTiny, active && styles.labelActive, text]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{t(label)}</Animated.Text>
    </Pressable>
  );
}

function Ticket({ x, drop, index, part, papers }: { x: SharedValue<number>; drop: SharedValue<number>; index: number; part: number; papers: string[] }) {
  const dark = useThemeMode() === 'dark';
  const size = Math.min(part - 2, 82);
  // Ujung bawah struk tertinggal saat penjepitnya digeser, lalu berayun lurus lagi.
  const swing = useSharedValue(0);
  const last = useRef(index);
  useEffect(() => {
    if (last.current === index) return;
    const direction = Math.sign(index - last.current);
    last.current = index;
    swing.value = withSequence(withTiming(7 * direction, { duration: Motion.duration.press, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), withSpring(0, Motion.springSoft));
  }, [index, swing]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: (x.value + 0.5) * part - size / 2 }, { translateY: (drop.value - 1) * HEIGHT }, { rotate: `${swing.value}deg` }] }), [part, size]);
  const colors = dark ? papers : papers.map(() => Fixed.field);
  // Dihitung di luar animasi: React Compiler memindahkan callback map ke luar worklet, dan itu menutup paksa aplikasi di APK.
  const stops = colors.map((_, i) => i);
  const paper = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(x.value, stops, colors) }), [colors.join()]);
  return (
    <Animated.View style={[ticket.box, { width: size }, place]}>
      <Animated.View style={[ticket.paper, paper]} />
      <View style={ticket.torn}>{TEETH.map((i) => <Animated.View key={i} style={[ticket.tooth, { left: i * TOOTH + 1 }, paper]} />)}</View>
    </Animated.View>
  );
}

const HEIGHT = 72;
const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;

// Struk selalu kertas terang bergaris gelap, sama seperti struk di halaman Pesanan.
const ticket = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 4, height: 64, transformOrigin: 'top' },
  paper: { flex: 1, ...outline, borderBottomWidth: 0 },
  torn: { height: 8, overflow: 'hidden' },
  tooth: { position: 'absolute', top: -4, width: 8, height: 8, transform: [{ rotate: '45deg' }], ...outline, borderWidth: 2 },
});

const makeStyles = (Senja: Palette) => StyleSheet.create({
  bar: { backgroundColor: Senja.bar, borderTopWidth: Metric.border, borderColor: Senja.ink },
  row: { flexDirection: 'row', height: HEIGHT, width: '100%', maxWidth: 560, alignSelf: 'center' },
  // Yang jatuh dari balik rel tidak boleh terlihat di atas bar.
  hanging: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  rail: { position: 'absolute', left: 0, right: 0, top: 0, height: 11, borderBottomWidth: Metric.border, borderColor: Senja.ink, backgroundColor: '#C9C2D6' },
  shine: { height: 2, marginTop: 2, backgroundColor: Fixed.field },
  item: { flex: 1, alignItems: 'center', zIndex: 1 },
  icon: { width: 48, height: 24, marginTop: 18, alignItems: 'center', justifyContent: 'center' },
  filled: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: { marginTop: 2, fontSize: 12, lineHeight: 16, fontWeight: '700' },
  // Lima tab di HP kecil: "Ringkasan" tetap muat di dalam struknya.
  labelNarrow: { fontSize: 11, letterSpacing: -0.2 },
  labelTiny: { fontSize: 10.5, letterSpacing: -0.3 },
  labelActive: { fontWeight: '900' },
});
