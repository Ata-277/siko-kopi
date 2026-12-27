import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import QrCode from '@/components/qr-code';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';

interface StickerWallProps {
  // Isi QR-nya.
  value: string;
  color: string;
  // Yang sedang ditampilkan, misalnya "Meja 2 dari 6".
  place: string;
  // Sebutannya di tombol pindah: "Meja" jadi "Meja berikutnya".
  what: string;
  onPrev?: () => void;
  onNext?: () => void;
  // Tulisan di bawah kodenya.
  children: React.ReactNode;
}

// Satu stiker besar di atas meja kayu, untuk di-screenshot dan dicetak.
export default function StickerWall({ value, color, place, what, onPrev, onNext, children }: StickerWallProps) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.wall, { backgroundColor: color }]}>
      <View style={styles.show}>
        <Sticker key={value} value={value}>{children}</Sticker>
        {/* Meja kayunya, terlihat dari depan. */}
        <View style={styles.table} />
      </View>
      <View style={styles.turn}>
        <Turn icon="chevron-back" label={`${what} sebelumnya`} onPress={onPrev} />
        <Text style={styles.place} accessibilityLiveRegion="polite">{place}</Text>
        <Turn icon="chevron-forward" label={`${what} berikutnya`} onPress={onNext} />
      </View>
    </View>
  );
}

// Ditempel: datang agak miring dan sedikit terangkat, lalu rata.
function Sticker({ value, children }: { value: string; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const { width } = useWindowDimensions();
  const size = Math.min(232, width - 88);
  const stick = useSharedValue(0);
  useEffect(() => {
    stick.value = withSpring(1, Motion.springSoft);
  }, [stick]);
  const slap = useAnimatedStyle(() => ({ transform: [{ rotate: `${(1 - stick.value) * -7}deg` }, { scale: 1.12 - stick.value * 0.12 }] }));
  return (
    <Animated.View style={[styles.sticker, slap]}>
      <QrCode value={value} size={size} />
      <View style={{ width: size }}>{children}</View>
      <Text raw style={styles.brand} maxFontSizeMultiplier={1}>Siko Kopi, scan dari aplikasi</Text>
    </Animated.View>
  );
}

function Turn({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress?: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Brutal bg={Fixed.orange} radius={10} offset={3} innerStyle={styles.button} label={label} disabled={!onPress} onPress={onPress ?? (() => {})}>
      <Ionicons name={icon} size={22} color={Fixed.ink} />
    </Brutal>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  wall: { marginHorizontal: -16, paddingTop: 22, paddingBottom: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink },
  show: { alignItems: 'center' },
  table: { alignSelf: 'stretch', height: 20, marginTop: -3, backgroundColor: Fixed.orange, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Fixed.ink },
  sticker: { zIndex: 1, alignItems: 'center', paddingHorizontal: 10, paddingTop: 10, paddingBottom: 8, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: Fixed.field, ...outline },
  brand: { marginTop: 7, fontSize: 13, lineHeight: 18, fontWeight: '800', color: Fixed.ink },
  turn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, paddingHorizontal: 16 },
  button: { width: 46, height: 44, alignItems: 'center', justifyContent: 'center' },
  place: { flexShrink: 1, textAlign: 'center', fontSize: 17, lineHeight: 23, fontWeight: '900', color: Fixed.ink },
});
