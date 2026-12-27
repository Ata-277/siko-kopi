import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';

const WIDTH = 148;
const HEIGHT = 178;

interface ApronProps {
  color: string;
  name: string;
  uri?: string | null;
  scale?: number;
  // Gilirannya berayun saat halaman dibuka.
  order?: number;
  // Nama di dada celemek. Yang kecil namanya ditulis di luar supaya terbaca.
  tag?: boolean;
  busy?: boolean;
}

// Celemek kafe yang tergantung di pakunya. Satu celemek = satu orang yang boleh di belakang meja bar.
export default function Apron({ color, name, uri, scale = 1, order = 0, tag, busy }: ApronProps) {
  const swing = useSharedValue(0);
  useEffect(() => {
    swing.value = order % 2 ? -8 : 8;
    swing.value = withDelay(80 + order * 90, withSpring(0, { damping: 4, stiffness: 60, mass: 1, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [uri, order, swing]);
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const cloth = { backgroundColor: color };
  return (
    <View style={{ width: WIDTH * scale, height: HEIGHT * scale }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={[styles.box, { transform: [{ scale }] }]}>
        <Animated.View style={[styles.box, { transformOrigin: 'top' }, hang]}>
          <View style={styles.loop}><View style={[styles.loopCloth, { borderColor: color }]}><View style={styles.loopHole} /></View></View>
          <View style={[styles.string, styles.stringLeft]} />
          <View style={[styles.string, styles.stringRight]} />
          <View style={[styles.skirt, cloth]} />
          <View style={[styles.bib, cloth]} />
          {/* Menutup garis atas rok di antara kedua sisi dada, jadi kainnya satu lembar. */}
          <View style={[styles.joint, cloth]} />
          <View style={styles.pen} />
          <View style={[styles.pen, { left: 88, height: 20, backgroundColor: Fixed.field }]} />
          <View style={[styles.pocket, cloth]} />
          <View style={styles.badge}>
            {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={Motion.duration.tab} accessibilityIgnoresInvertColors /> : <Text raw style={styles.initial} maxFontSizeMultiplier={1}>{name.trim().charAt(0).toUpperCase()}</Text>}
            {busy && <View style={styles.busy}><ActivityIndicator color={Fixed.cream} /></View>}
          </View>
          {tag && <View style={styles.tag}><Text raw style={styles.tagText} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1}>{name}</Text></View>}
        </Animated.View>
        <View style={styles.peg} />
      </View>
    </View>
  );
}

// Paku yang masih kosong: tempat celemek berikutnya.
export function EmptyHook({ scale = 1 }: { scale?: number }) {
  return (
    <View style={{ width: WIDTH * scale, height: HEIGHT * scale }}>
      <View style={[styles.box, { transform: [{ scale }] }]}>
        <View style={styles.ghost}><Ionicons name="add" size={64} color={Fixed.ink} /></View>
        <View style={styles.peg} />
      </View>
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT, transformOrigin: 'left top' },
  peg: { position: 'absolute', left: 66, top: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: Fixed.yellow, ...outline },
  loop: { position: 'absolute', left: 46, top: 7, width: 56, height: 60, borderRadius: 28, ...outline },
  loopCloth: { flex: 1, borderWidth: 5, borderRadius: 25 },
  loopHole: { flex: 1, borderRadius: 20, ...outline },
  bib: { position: 'absolute', left: 32, top: 42, width: 84, height: 62, borderTopLeftRadius: 12, borderTopRightRadius: 12, ...outline, borderBottomWidth: 0 },
  skirt: { position: 'absolute', left: 10, top: 96, width: 128, height: 80, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, ...outline },
  joint: { position: 'absolute', left: 35, top: 95, width: 78, height: 8 },
  string: { position: 'absolute', top: 108, width: 24, height: 6, borderRadius: 3, backgroundColor: Fixed.ink },
  stringLeft: { left: -4, transform: [{ rotate: '-32deg' }] },
  stringRight: { right: -4, transform: [{ rotate: '32deg' }] },
  pocket: { position: 'absolute', left: 40, top: 142, width: 68, height: 26, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, ...outline },
  pen: { position: 'absolute', left: 76, top: 134, width: 8, height: 16, borderRadius: 3, backgroundColor: Fixed.orange, ...outline, borderWidth: 2 },
  badge: { position: 'absolute', left: 47, top: 48, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: Fixed.field, ...outline },
  initial: { fontSize: 27, lineHeight: 34, fontWeight: '900', color: Fixed.ink },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30, 16, 36, 0.5)' },
  tag: { position: 'absolute', left: 25, top: 108, width: 98, height: 26, borderRadius: 4, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.field, ...outline, borderWidth: 2, transform: [{ rotate: '-2deg' }] },
  tagText: { fontSize: 14, lineHeight: 18, fontWeight: '900', color: Fixed.ink },
  ghost: { position: 'absolute', left: 16, top: 24, width: 116, height: 146, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderStyle: 'dashed', ...outline },
});
