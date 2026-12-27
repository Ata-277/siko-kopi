import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import { Text } from '@/components/text';
import type { IconName } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';

// Warna gantungan tiap kunci. Halaman yang dibukanya memakai warna yang sama.
export const KEY = { shift: Fixed.yellow, ulasan: STAGE.ready, meja: Fixed.lilac, menu: '#8FE06B', promo: Fixed.pink, acara: Fixed.orange, jam: STAGE.delivery, staff: Fixed.peach, audit: Fixed.field, kas: Fixed.yellow };
export interface CafeKey { id: keyof typeof KEY; title: string; hint: string; icon: IconName; to: Href }

const SWAY = { damping: 5, stiffness: 90, mass: 1, reduceMotion: Motion.reduceMotion };

// Gantungan kunci di dinding belakang: satu kunci = satu halaman yang boleh dibuka akun ini.
export default function KeyRack({ keys }: { keys: CafeKey[] }) {
  const styles = useStyles(makeStyles);
  return <View style={styles.rack}>{keys.map((k, i) => <KeyRow key={k.id} item={k} order={i} />)}</View>;
}

function KeyRow({ item: k, order }: { item: CafeKey; order: number }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  const swing = useSharedValue(16);
  useEffect(() => {
    if (seen) swing.value = withDelay(60 + order * 70, withSpring(0, SWAY), Motion.reduceMotion);
  }, [seen, order, swing]);
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  return (
    <Pressable
      onPress={() => router.push(k.to)}
      // Kuncinya tersenggol jari.
      onPressIn={() => { swing.value = withSpring(-14, Motion.springPress); }}
      onPressOut={() => { swing.value = withSpring(0, SWAY); }}
      accessibilityRole="button"
      accessibilityLabel={`${k.title}. ${k.hint}`}
      style={({ pressed }) => [styles.row, order > 0 && styles.next, pressed && { backgroundColor: Senja.cream }]}>
      <View style={styles.hook}>
        <Animated.View style={[styles.hang, hang]}>
          <View style={styles.blade}><View style={styles.tooth} /><View style={[styles.tooth, { top: 41, width: 7 }]} /></View>
          <View style={styles.ring} />
          <View style={[styles.fob, { backgroundColor: KEY[k.id] }]}><Ionicons name={k.icon} size={20} color={Fixed.ink} /></View>
        </Animated.View>
        <View style={styles.peg} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{k.title}</Text>
        <SwapText text={k.hint} style={styles.hint} />
      </View>
      <Ionicons name="chevron-forward" size={20} color={Senja.ink} />
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  rack: { marginHorizontal: -16, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingHorizontal: 16 },
  next: { borderTopWidth: 2, borderColor: Senja.faint },
  text: { flex: 1, paddingVertical: 9 },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  hint: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: Senja.inkSoft },
  hook: { width: 52, height: 76 },
  peg: { position: 'absolute', left: 20, top: 4, width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.yellow },
  hang: { position: 'absolute', left: 0, right: 0, top: 9, height: 64, transformOrigin: 'top' },
  ring: { position: 'absolute', left: 17, top: 0, width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: Senja.ink },
  fob: { position: 'absolute', left: 7, top: 13, width: 38, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 3, borderColor: Senja.ink },
  // Batang kuncinya mengintip dari balik gantungan.
  blade: { position: 'absolute', left: 23, top: 10, width: 6, height: 52, borderRadius: 3, backgroundColor: Senja.ink },
  tooth: { position: 'absolute', left: 5, top: 47, width: 5, height: 4, backgroundColor: Senja.ink },
});
