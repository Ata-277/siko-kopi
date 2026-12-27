import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { monthGrid } from '@/lib/back-office';
import { dateKey, DAY_NAMES, MONTH_NAMES } from '@/lib/cafe-time';

export interface Mark { color: string; title: string }
// month dihitung dari 0, seperti Date.
export interface Month { year: number; month: number }
export const monthOf = (key: string): Month => ({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) - 1 });
const keyOf = ({ year, month }: Month, date: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;

interface MonthCalendarProps {
  month: Month;
  onMonth: (m: Month) => void;
  // "2026-12-31"
  picked: string | null;
  onPick: (key: string) => void;
  marks: Record<string, Mark>;
}

// Kalender dinding satu bulan: Minggu merah, acara ditempeli warna posternya, dan tanggal yang dipilih dilingkari spidol.
export default function MonthCalendar({ month, onMonth, picked, onPick, marks }: MonthCalendarProps) {
  const styles = useStyles(makeStyles);
  const today = dateKey(Date.now());
  const first = monthOf(today);
  const at = month.year * 12 + month.month;
  const atFirst = at <= first.year * 12 + first.month;
  const go = (by: number) => onMonth({ year: Math.floor((at + by) / 12), month: (at + by) % 12 });

  // Lembarnya bergeser dari arah bulan yang dituju.
  const slide = useSharedValue(0);
  const last = useRef(at);
  useEffect(() => {
    if (last.current === at) return;
    slide.value = at > last.current ? 1 : -1;
    last.current = at;
    slide.value = withTiming(0, { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [at, slide]);
  const page = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(slide.value), transform: [{ translateX: slide.value * 28 }] }));

  return (
    <Brutal>
      <View style={styles.head}>
        <Nav icon="chevron-back" label="Bulan sebelumnya" disabled={atFirst} onPress={() => go(-1)} />
        <View style={{ flex: 1 }}><SwapText heading text={`${MONTH_NAMES[month.month]} ${month.year}`} style={styles.month} /></View>
        <Nav icon="chevron-forward" label="Bulan berikutnya" onPress={() => go(1)} />
      </View>
      <View style={styles.sheet}>
        <View style={styles.week}>
          {DAY_NAMES.map((d, i) => <Text key={d} style={[styles.dayName, i === 0 && styles.sunday]} maxFontSizeMultiplier={1.1}>{d.slice(0, 3)}</Text>)}
        </View>
        <Animated.View style={[styles.grid, page]}>
          {monthGrid(month.year, month.month).map((date, i) => {
            if (!date) return <View key={`kosong${i}`} style={styles.cell} />;
            const key = keyOf(month, date);
            return <Day key={key} date={date} month={MONTH_NAMES[month.month]} sunday={i % 7 === 0} past={key < today} today={key === today} on={key === picked} mark={marks[key]} onPress={() => onPick(key)} />;
          })}
        </Animated.View>
      </View>
    </Brutal>
  );
}

function Nav({ icon, label, disabled, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; disabled?: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [styles.nav, disabled && { opacity: 0.3 }, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={24} color={Fixed.ink} />
    </Pressable>
  );
}

interface DayProps { date: number; month: string; sunday: boolean; past: boolean; today: boolean; on: boolean; mark?: Mark; onPress: () => void }
function Day({ date, month, sunday, past, today, on, mark, onPress }: DayProps) {
  const styles = useStyles(makeStyles);
  const ring = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    ring.value = on ? withSpring(1, Motion.springSoft) : withTiming(0, { duration: Motion.duration.press, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [on, ring]);
  const drawn = useAnimatedStyle(() => ({ opacity: Math.min(1, ring.value * 2), transform: [{ rotate: '-12deg' }, { scale: 1.5 - ring.value * 0.5 }] }));
  return (
    <Pressable
      onPress={onPress}
      disabled={past}
      accessibilityRole="button"
      accessibilityLabel={[`${date} ${month}`, today && 'hari ini', mark && `ada acara ${mark.title}`].filter(Boolean).join(', ')}
      accessibilityState={{ selected: on, disabled: past }}
      style={({ pressed }) => [styles.cell, past && { opacity: 0.35 }, pressed && { opacity: 0.6 }]}>
      {mark && <View style={[styles.patch, { backgroundColor: mark.color }]} />}
      <Text raw style={[styles.date, sunday && styles.sunday, mark && { color: Fixed.ink }, today && styles.today]} maxFontSizeMultiplier={1.1}>{date}</Text>
      <Animated.View style={[styles.ring, drawn]} pointerEvents="none" />
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.orange },
  nav: { width: 52, height: 50, alignItems: 'center', justifyContent: 'center' },
  month: { textAlign: 'center', fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  sheet: { padding: 8 },
  week: { flexDirection: 'row' },
  dayName: { width: '14.28%', textAlign: 'center', fontSize: 13, lineHeight: 22, fontWeight: '800', color: Senja.inkSoft },
  sunday: { color: Senja.danger },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center' },
  date: { fontSize: 17, lineHeight: 23, fontWeight: '900', fontVariant: ['tabular-nums'], color: Senja.ink },
  today: { textDecorationLine: 'underline' },
  patch: { position: 'absolute', width: 32, height: 32, borderRadius: 4, borderWidth: 2, borderColor: Senja.ink, transform: [{ rotate: '-4deg' }] },
  // Lingkaran spidol: agak lonjong dan miring.
  ring: { position: 'absolute', width: 42, height: 36, borderRadius: 20, borderWidth: 3.5, borderColor: Fixed.pink },
});
