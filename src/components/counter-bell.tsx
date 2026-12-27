import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';

const RAYS = [-64, -32, 0, 32, 64];

// Bel di meja kasir. Kuning = notifikasi aktif. Berdering sendiri kalau ada kabar baru, dan bisa dipencet.
export default function CounterBell({ on, unread }: { on: boolean; unread: number }) {
  const t = useT();
  const press = useSharedValue(0);
  const ring = useSharedValue(0);
  const strike = () => {
    press.value = withSequence(withTiming(1, { duration: 70, reduceMotion: Motion.reduceMotion }), withSpring(0, Motion.springSoft));
    ring.value = 1;
    ring.value = withSpring(0, { damping: 3, stiffness: 190, mass: 0.6, reduceMotion: Motion.reduceMotion });
  };
  useEffect(() => {
    if (unread > 0 && on) strike();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread, on]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateY: press.value * 7 }] }));
  const dome = useAnimatedStyle(() => ({ transform: [{ rotate: `${ring.value * 5}deg` }] }));
  const sound = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(ring.value) * 3) }));
  return (
    <Pressable
      onPress={() => {
        strike();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Bunyikan bel')}
      style={styles.box}>
      <Animated.View style={[StyleSheet.absoluteFill, sound]}>
        {RAYS.map((deg) => <View key={deg} style={[styles.ray, { transform: [{ rotate: `${deg}deg` }, { translateY: -70 }] }]} />)}
      </Animated.View>
      <Animated.View style={[styles.swing, dome]}>
        <Animated.View style={[styles.knob, knob]} />
        <View style={[styles.dome, !on && { backgroundColor: Fixed.field }]}><View style={styles.shine} /></View>
      </Animated.View>
      <View style={styles.base} />
    </Pressable>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  box: { width: 124, height: 104, alignItems: 'center', justifyContent: 'flex-end' },
  ray: { position: 'absolute', left: 60, bottom: 14, width: 4, height: 13, borderRadius: 2, backgroundColor: Fixed.ink },
  swing: { alignItems: 'center', transformOrigin: 'bottom' },
  knob: { width: 24, height: 17, marginBottom: -4, borderRadius: 6, backgroundColor: Fixed.pink, ...outline },
  dome: { width: 98, height: 52, borderTopLeftRadius: 49, borderTopRightRadius: 49, backgroundColor: Fixed.yellow, ...outline },
  shine: { position: 'absolute', left: 17, top: 13, width: 9, height: 19, borderRadius: 5, backgroundColor: Fixed.field, transform: [{ rotate: '28deg' }] },
  base: { width: 118, height: 13, marginTop: -3, borderRadius: 5, backgroundColor: Fixed.ink },
});
