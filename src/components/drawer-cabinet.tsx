import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import { Text } from '@/components/text';
import type { IconName } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Accent, Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { useStyles } from '@/context/theme';

export interface Drawer { title: string; hint: string; icon: IconName; bg: Accent; to: Href }

// Seberapa jauh laci tertarik keluar saat ditekan.
const PULL = 9;

// Lemari laci di belakang meja kasir: satu laci untuk tiap halaman, dengan kabar singkat isinya.
export default function DrawerCabinet({ drawers }: { drawers: Drawer[] }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.cabinet}>
      {drawers.map((d, i) => <DrawerFront key={d.title} drawer={d} index={i} />)}
    </View>
  );
}

// Muka lacinya cerah di kedua mode; hanya lemarinya yang ikut tema.
function DrawerFront({ drawer: d, index }: { drawer: Drawer; index: number }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const pull = useSharedValue(0);
  // Saat halaman dibuka lacinya masih terjulur, lalu didorong masuk satu per satu.
  const out = useSharedValue(1);
  useEffect(() => {
    out.value = withDelay(120 + index * 60, withSpring(0, Motion.springSoft), Motion.reduceMotion);
  }, [out, index]);
  const front = useAnimatedStyle(() => ({ transform: [{ translateY: pull.value * PULL + out.value * 26 }] }));
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pull.value * 0.18 }] }));
  return (
    <Pressable
      onPress={() => router.push(d.to)}
      onPressIn={() => (pull.value = withSpring(1, Motion.springPress))}
      onPressOut={() => (pull.value = withSpring(0, Motion.springPress))}
      accessibilityRole="button"
      accessibilityLabel={`${t(d.title)}. ${t(d.hint)}`}
      style={styles.slot}>
      <Animated.View style={[styles.front, { backgroundColor: Fixed[d.bg] }, front]}>
        <View style={styles.plate}>
          <Animated.View style={icon}><Ionicons name={d.icon} size={18} color={Fixed.ink} /></Animated.View>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>{d.title}</Text>
        </View>
        <SwapText text={d.hint} style={styles.hint} lines={1} />
        <View style={styles.pull} />
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  cabinet: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, padding: 4, gap: 4, borderRadius: 10, overflow: 'hidden', backgroundColor: Senja.ink },
  // Bagian dalam lemari gelap: terlihat di celah atas saat lacinya tertarik.
  slot: { flexBasis: '45%', flexGrow: 1, height: 98, overflow: 'hidden', borderRadius: 5, backgroundColor: Fixed.ink },
  front: { flex: 1, padding: 9, borderRadius: 5 },
  plate: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 9, borderRadius: 5, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  title: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '900', color: Fixed.ink },
  hint: { marginTop: 4, marginLeft: 2, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
  pull: { position: 'absolute', left: '50%', bottom: 8, width: 46, height: 10, marginLeft: -23, borderRadius: 3, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: Fixed.ink },
});
