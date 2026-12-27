import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Reveal } from '@/components/auth-form';
import { Text } from '@/components/text';
import type { IconName } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';

interface FoldProps {
  title: string;
  icon?: IconName;
  // Kotak dengan garis tepi. Tanpa ini hanya baris dengan garis pemisah.
  box?: boolean;
  // Diisi kalau halaman yang mengatur mana yang terbuka.
  open?: boolean;
  onToggle?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

// Baris yang membuka isinya di tempat. Panahnya membalik, isinya tumbuh dari bawah judul.
export default function Fold({ title, icon, box, open: controlled, onToggle, style, children }: FoldProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const flip = useSharedValue(open ? -1 : 1);
  useEffect(() => {
    flip.value = withTiming(open ? -1 : 1, { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [open, flip]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ scaleY: flip.value }] }));
  // Yang terbuka judulnya menyala (di mode gelap kuning).
  const lit = open ? Senja.title : Senja.ink;
  return (
    <View style={[box ? styles.box : styles.line, style]}>
      <Pressable onPress={onToggle ?? (() => setOwn(!own))} accessibilityRole="button" accessibilityLabel={t(title)} aria-expanded={open} style={({ pressed }) => [styles.head, box && styles.inset, pressed && { opacity: 0.7 }]}>
        {icon && <Ionicons name={icon} size={20} color={Senja.ink} />}
        <Text style={[styles.title, { color: lit }]}>{title}</Text>
        <Animated.View style={chevron}><Ionicons name="chevron-down" size={22} color={lit} /></Animated.View>
      </Pressable>
      <Reveal open={open}><View style={[styles.body, box && styles.inset]}>{children}</View></Reveal>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  box: { borderRadius: 12, borderWidth: 2, borderColor: Senja.ink },
  line: { borderTopWidth: 2, borderColor: Senja.faint },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 8 },
  inset: { paddingHorizontal: 14 },
  title: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  body: { paddingBottom: 18 },
});
