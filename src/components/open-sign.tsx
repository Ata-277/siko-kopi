import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useCafe } from '@/context/cafe-context';
import { useT } from '@/context/language';
import { usePalette } from '@/context/theme';
import { Crowd, describeStatus } from '@/lib/cafe-status';
import { routes } from '@/lib/routes';

const CROWD: Record<Crowd, string> = { Sepi: 'Lagi sepi', Sedang: 'Lumayan ramai', Ramai: 'Lagi ramai' };
// Tinggi tali penggantung.
export const SIGN_DROP = 26;

// Papan buka/tutup yang tergantung di tali, seperti di pintu kafe. Berayun sekali saat statusnya datang atau berubah.
export default function OpenSign({ width, ropeY }: { width: number; ropeY: (x: number) => number }) {
  const { ink } = usePalette();
  const { status } = useCafe();
  const t = useT();
  const view = status && describeStatus(status, Date.now());
  const swing = useSharedValue(0);
  const title = view?.title;
  const push = () => {
    swing.value = -6;
    swing.value = withSpring(0, { damping: 4, stiffness: 70, mass: 1, reduceMotion: Motion.reduceMotion });
  };
  useEffect(() => {
    if (title) push();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  if (!view) return <View style={{ height: 84 }} />;
  const detail = view.crowd ? `${CROWD[view.crowd]}, siap ±${view.minutes} menit` : view.detail;
  return (
    <Animated.View style={[styles.wrap, { width }, style]}>
      {[STRING, width - STRING].map((x) => (
        <View key={x} style={[styles.string, { left: x, top: ropeY(x), height: SIGN_DROP - ropeY(x) + 8, backgroundColor: ink }]} />
      ))}
      <Pressable
        onPressIn={push}
        onPress={() => router.push(routes.cafe)}
        accessibilityRole="button"
        accessibilityLabel={`${t(view.title)}. ${t(detail)}`}
        style={[styles.board, !view.open && { backgroundColor: Fixed.cream }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{view.title}</Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={Fixed.ink} />
      </Pressable>
    </Animated.View>
  );
}

const STRING = 26;
const styles = StyleSheet.create({
  wrap: { paddingTop: SIGN_DROP, transformOrigin: 'top' },
  string: { position: 'absolute', width: 3, borderRadius: 2, zIndex: 1 },
  board: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingLeft: 14, paddingRight: 8, borderRadius: 8, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  detail: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
});
