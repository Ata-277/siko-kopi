import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import NameCup from '@/components/name-cup';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, SKY } from '@/constants/senja';
import { useT } from '@/context/language';
import { useDayPhase } from '@/hooks/use-day-phase';

interface PolaroidProps {
  name: string;
  uri?: string | null;
  uploading?: boolean;
  // Tanpa ini fotonya tidak bisa diganti (tamu).
  onPress?: () => void;
}

// Foto langganan yang ditempel di dinding kafe. Belum punya foto: gelas bernama miliknya yang dipajang.
export default function Polaroid({ name, uri, uploading, onPress }: PolaroidProps) {
  const t = useT();
  const phase = useDayPhase();
  const swing = useSharedValue(0);
  // Berayun di pakunya saat halaman dibuka dan setiap kali fotonya berganti.
  useEffect(() => {
    swing.value = 7;
    swing.value = withSpring(0, { damping: 5, stiffness: 90, mass: 1, reduceMotion: Motion.reduceMotion });
  }, [uri, swing]);
  // Ditekan = fotonya lurus dan sedikit terangkat dari dinding.
  const press = useSharedValue(0);
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${(swing.value - 3) * (1 - press.value)}deg` }, { scale: 1 + press.value * 0.03 }] }));
  return (
    <Animated.View style={[styles.wrap, hang]}>
      <Pressable onPress={onPress} onPressIn={() => { press.value = withSpring(1, Motion.springPress); }} onPressOut={() => { press.value = withSpring(0, Motion.springSoft); }} disabled={!onPress || uploading} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={onPress && t('Ganti foto profil')} style={styles.frame}>
        <View style={[styles.photo, { backgroundColor: SKY.light[phase ?? 'siang'] }]}>
          {uri ? (
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={Motion.duration.tab} accessibilityIgnoresInvertColors />
          ) : (
            <NameCup scale={0.68} name={name} placeholder="Namamu" phase={phase} />
          )}
          {uploading && <View style={styles.uploading}><ActivityIndicator color={Fixed.cream} /></View>}
        </View>
        <View style={styles.caption}>
          {onPress && (
            <>
              <Ionicons name="camera" size={16} color={Fixed.ink} />
              <Text style={styles.captionText}>{uri ? 'Ganti foto' : 'Pasang foto'}</Text>
            </>
          )}
        </View>
      </Pressable>
      <View style={styles.nail} pointerEvents="none" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { transformOrigin: 'top' },
  frame: { width: 132, padding: 9, paddingTop: 11, borderRadius: 4, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  photo: { height: 112, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', borderWidth: 2, borderColor: Fixed.ink },
  uploading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30, 16, 36, 0.5)' },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 30, marginBottom: -4 },
  captionText: { fontSize: 13, fontWeight: '900', color: Fixed.ink },
  nail: { position: 'absolute', top: -6, left: 60, width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
});
