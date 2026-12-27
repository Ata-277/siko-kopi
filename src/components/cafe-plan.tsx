import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';
import { CafeView, PLAN_AT, PLAN_RATIO, TABLE_IDS, TABLE_STATE, TableId, TABLES } from '@/lib/cafe-map';
import type { DayPhase } from '@/lib/day-phase';
import type { TableState } from '@/lib/tables-api';

// Dibuat dari model yang sama dengan versi 3D-nya, jadi letaknya persis.
const IMAGES: Record<DayPhase, Record<CafeView, number>> = {
  pagi: { luar: require('../../assets/images/kafe/pagi-luar.webp'), 1: require('../../assets/images/kafe/pagi-1.webp'), 2: require('../../assets/images/kafe/pagi-2.webp') },
  siang: { luar: require('../../assets/images/kafe/siang-luar.webp'), 1: require('../../assets/images/kafe/siang-1.webp'), 2: require('../../assets/images/kafe/siang-2.webp') },
  sore: { luar: require('../../assets/images/kafe/sore-luar.webp'), 1: require('../../assets/images/kafe/sore-1.webp'), 2: require('../../assets/images/kafe/sore-2.webp') },
  malam: { luar: require('../../assets/images/kafe/malam-luar.webp'), 1: require('../../assets/images/kafe/malam-1.webp'), 2: require('../../assets/images/kafe/malam-2.webp') },
};
const VIEW_NAME: Record<CafeView, string> = { luar: 'Kafe dilihat dari luar', 1: 'Lantai 1 dilihat dari atas', 2: 'Lantai 2 dilihat dari atas' };

interface CafePlanProps {
  phase: DayPhase;
  view: CafeView;
  picked: TableId | null;
  // Nomor mejanya. Disembunyikan selama gambarnya cuma pengganti sebelum 3D-nya siap.
  tags: boolean;
  states: Partial<Record<TableId, TableState>>;
  onPick: (id: TableId | null) => void;
}

// Kafe versi gambar: dilihat dari atas, tersimpan di aplikasi, jalan tanpa internet.
export default function CafePlan({ phase, view, picked, tags, states, onPick }: CafePlanProps) {
  const t = useT();
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const measure = (e: LayoutChangeEvent) => setRoom(e.nativeEvent.layout);
  const width = Math.min(room.width, room.height * PLAN_RATIO);
  return (
    <Pressable style={styles.room} onLayout={measure} onPress={() => onPick(null)} accessible={false}>
      {width > 0 && (
        <View style={{ width, aspectRatio: PLAN_RATIO }}>
          <Image source={IMAGES[phase][view]} style={StyleSheet.absoluteFill} contentFit="contain" transition={260} accessibilityLabel={t(VIEW_NAME[view])} />
          {tags && TABLE_IDS.filter((id) => TABLES[id].view === view).map((id, i) => <Tag key={id} id={id} order={i} on={picked === id} state={states[id]} onPress={() => onPick(id)} />)}
        </View>
      )}
    </Pressable>
  );
}

function Tag({ id, order, on, state, onPress }: { id: TableId; order: number; on: boolean; state?: TableState; onPress: () => void }) {
  const t = useT();
  const { label, seats } = TABLES[id];
  const [x, y] = PLAN_AT[id];
  const land = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    land.value = withDelay(180 + order * Motion.stagger, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [land, order]);
  useEffect(() => {
    lift.value = withSpring(on ? 1 : 0, Motion.springSoft);
  }, [lift, on]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, land.value * 2), transform: [{ translateY: (1 - land.value) * -14 - lift.value * 4 }, { scale: 1 + lift.value * 0.12 }] }));
  return (
    // Kotaknya 64 x 44 dan berpusat di mejanya, jadi yang ditekan memang mejanya.
    <Pressable style={[styles.spot, { left: `${x}%`, top: `${y}%`, zIndex: on ? 2 : 1 }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={t(`${id === 'RUANG-MEETING' ? 'Meeting room' : `Meja ${label}`}, ${seats} kursi`) + (state ? `, ${t(TABLE_STATE[state].text)}` : '')} accessibilityState={{ selected: on }}>
      <Animated.View style={[styles.tag, state && { backgroundColor: TABLE_STATE[state].color }, on && { backgroundColor: Fixed.yellow }, style]}>
        <Text raw style={styles.tagText} maxFontSizeMultiplier={1.2}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute', width: 64, height: 44, marginLeft: -32, marginTop: -22, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.cream },
  tagText: { fontSize: 12, lineHeight: 16, fontWeight: '900', color: Fixed.ink },
});
