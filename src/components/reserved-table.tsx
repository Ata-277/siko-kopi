import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';

// Yang digambar paling banyak segini; sisanya ditulis sebagai angka.
const STOOLS = 7;

// Papan di meja yang isinya mengikuti pilihan pelanggan, dan bangku sebanyak orangnya.
export default function ReservedTable({ pax, when, name }: { pax: number; when: string; name: string }) {
  const shown = Math.min(pax, STOOLS);
  return (
    <View>
      <View style={styles.sign} accessible accessibilityLiveRegion="polite">
        <SwapText text={`Meja untuk ${pax}`} style={styles.title} />
        <SwapText text={when} style={styles.when} />
        <Text raw style={styles.name} numberOfLines={1}>{name}</Text>
      </View>
      <View style={styles.feet}><View style={styles.foot} /><View style={styles.foot} /></View>
      <View style={styles.plank} />
      <View style={styles.floor}>
        <View style={[styles.leg, { left: 18 }]} />
        <View style={[styles.leg, { right: 18 }]} />
        {Array.from({ length: shown }, (_, i) => <Stool key={i} />)}
        {pax > STOOLS && <Text raw style={styles.more}>+{pax - STOOLS}</Text>}
      </View>
    </View>
  );
}

function Stool() {
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.value = withSpring(1, Motion.springSoft);
  }, [pop]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 2), transform: [{ scale: 0.5 + pop.value * 0.5 }] }));
  return (
    <Animated.View style={[styles.stool, style]}>
      <View style={styles.seat} />
      <View style={styles.legs}>
        <View style={[styles.stick, { transform: [{ rotate: '9deg' }] }]} />
        <View style={[styles.stick, { transform: [{ rotate: '-9deg' }] }]} />
      </View>
    </Animated.View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  sign: { alignSelf: 'center', minWidth: 236, maxWidth: '92%', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 18, borderRadius: 8, backgroundColor: Fixed.field, ...outline },
  title: { fontSize: 25, lineHeight: 31, fontWeight: '900', letterSpacing: -0.4, textAlign: 'center', color: Fixed.ink },
  when: { fontSize: 16, lineHeight: 22, fontWeight: '900', textAlign: 'center', color: Fixed.ink },
  name: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.inkSoft },
  feet: { flexDirection: 'row', alignSelf: 'center', width: 150, justifyContent: 'space-between' },
  foot: { width: 5, height: 11, backgroundColor: Fixed.ink },
  plank: { height: 16, borderRadius: 5, backgroundColor: Fixed.peach, ...outline },
  floor: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 7, height: 62, paddingHorizontal: 30 },
  leg: { position: 'absolute', top: -2, bottom: 0, width: 7, backgroundColor: Fixed.ink },
  stool: { width: 27, height: 42, alignItems: 'center' },
  seat: { width: 27, height: 11, borderRadius: 4, backgroundColor: Fixed.orange, ...outline, borderWidth: 2.5 },
  legs: { flexDirection: 'row', width: 17, height: 31, justifyContent: 'space-between' },
  stick: { width: 3.5, height: 31, backgroundColor: Fixed.ink },
  more: { alignSelf: 'center', fontSize: 17, fontWeight: '900', color: Fixed.ink },
});
