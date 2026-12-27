import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';

// Kotak saran kayu. Tiap laporan yang terkirim, secarik kertasnya masuk ke celahnya.
export default function SuggestionBox({ sent }: { sent: number }) {
  const drop = useSharedValue(1);
  useEffect(() => {
    if (!sent) return;
    drop.value = 0;
    // Kertas jatuh, jadi makin lama makin cepat.
    drop.value = withTiming(1, { duration: 620, easing: Easing.in(Easing.quad), reduceMotion: Motion.reduceMotion });
  }, [sent, drop]);
  const slip = useAnimatedStyle(() => ({ transform: [{ translateY: -46 + drop.value * 112 }, { rotate: `${(1 - drop.value) * -6}deg` }] }));
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={styles.air}>
        <Animated.View style={[styles.slip, slip]}><View style={styles.line} /><View style={[styles.line, { width: '60%' }]} /></Animated.View>
      </View>
      <View style={styles.lid}><View style={styles.slot} /></View>
      <View style={styles.box}><View style={styles.plate}><Text style={styles.name}>Kotak saran</Text></View></View>
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  // Batas bawahnya tepat di celah, jadi kertasnya tampak masuk.
  air: { width: 100, height: 58, marginBottom: -11, zIndex: 1, alignItems: 'center', overflow: 'hidden' },
  slip: { width: 62, height: 50, paddingTop: 10, alignItems: 'center', gap: 6, borderRadius: 3, backgroundColor: Fixed.field, ...outline },
  line: { width: '70%', height: 3, borderRadius: 2, backgroundColor: Fixed.ink },
  lid: { width: 196, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 5, backgroundColor: Fixed.peach, ...outline },
  slot: { width: 86, height: 6, borderRadius: 3, backgroundColor: Fixed.ink },
  box: { width: 180, height: 62, marginTop: -3, alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: Fixed.orange, ...outline },
  plate: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 5, backgroundColor: Fixed.field, ...outline, borderWidth: 2 },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Fixed.ink },
});
