import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';

export interface Seat { id: string; name: string; ready: boolean }

// Satu meja, satu gelas untuk tiap orang. Gelasnya mengepul begitu orangnya sudah memilih minuman.
export default function GroupTable({ seats }: { seats: Seat[] }) {
  const t = useT();
  return (
    <View style={styles.table}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cups}>
        {seats.map((s, i) => (
          <View key={s.id} accessible accessibilityLabel={`${s.name}, ${t(s.ready ? 'sudah pilih' : 'belum pilih')}`}>
            <Cup seat={s} index={i} />
          </View>
        ))}
      </ScrollView>
      <View style={styles.plank} />
    </View>
  );
}

function Cup({ seat, index }: { seat: Seat; index: number }) {
  const pop = useSharedValue(0);
  const steam = useSharedValue(seat.ready ? 1 : 0);
  useEffect(() => {
    pop.value = withDelay(80 + index * Motion.stagger, withSpring(1, Motion.springSoft));
  }, [pop, index]);
  useEffect(() => {
    steam.value = withTiming(seat.ready ? 1 : 0, { duration: 400, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [seat.ready, steam]);
  const land = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 2), transform: [{ translateY: (pop.value - 1) * 26 }] }));
  const rise = useAnimatedStyle(() => ({ opacity: steam.value, transform: [{ translateY: (1 - steam.value) * 12 }] }));
  const size = seat.name.length > 9 ? 10 : seat.name.length > 7 ? 11.5 : seat.name.length > 5 ? 13 : 15;
  return (
    <Animated.View style={[styles.cup, land]}>
      <Animated.View style={[styles.steam, rise]}>
        <View style={[styles.puff, { height: 13 }]} />
        <View style={[styles.puff, { height: 19 }]} />
        <View style={[styles.puff, { height: 13 }]} />
      </Animated.View>
      <View style={styles.handle} />
      <View style={styles.body}>{seat.ready && <View style={styles.coffee} />}</View>
      <View style={styles.sticker}><Text raw style={[styles.name, { fontSize: size }]} numberOfLines={1} maxFontSizeMultiplier={1}>{seat.name}</Text></View>
    </Animated.View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  table: { marginHorizontal: -16, marginTop: 14 },
  cups: { gap: 14, paddingHorizontal: 20, alignItems: 'flex-end' },
  plank: { height: 16, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.peach },
  cup: { width: 86, height: 84 },
  steam: { position: 'absolute', top: 0, left: 16, width: 36, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  puff: { width: 4, borderRadius: 2, backgroundColor: Fixed.ink },
  handle: { position: 'absolute', left: 58, bottom: 14, width: 26, height: 28, borderRadius: 14, borderWidth: 4, borderColor: Fixed.ink },
  body: { position: 'absolute', left: 3, bottom: 0, width: 64, height: 56, borderRadius: 5, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden', backgroundColor: Fixed.cream, ...outline },
  coffee: { height: 8, backgroundColor: '#7A4426' },
  sticker: { position: 'absolute', left: -2, bottom: 17, width: 76, height: 25, borderRadius: 5, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.yellow, transform: [{ rotate: '-3deg' }], ...outline, borderWidth: 2.5 },
  name: { fontWeight: '900', color: Fixed.ink },
});
