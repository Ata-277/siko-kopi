import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { calendarPage } from '@/lib/cafe-time';

const WIDTH = 104;
const HEIGHT = 126;

interface TearCalendarProps {
  // Lembar hari ini sudah disobek: yang tampak lembar besok.
  torn: boolean;
  // Sedang disobek: lembar hari ini jatuh dari kalender.
  tearing: boolean;
  onTorn: () => void;
}

// Kalender sobek yang tergantung di dinding kafe. Check-in = menyobek lembar hari ini.
export default function TearCalendar({ torn, tearing, onTorn }: TearCalendarProps) {
  const now = Date.now();
  return (
    <View style={styles.box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={[styles.page, styles.under, { transform: [{ rotate: '2.5deg' }] }]} />
      <View style={[styles.page, styles.under, { transform: [{ rotate: '-1.5deg' }] }]} />
      <Page at={now} plus={torn ? 1 : 0} />
      {tearing && <Falling onDone={onTorn}><Page at={now} plus={0} /></Falling>}
      <View style={styles.binding}><View style={styles.nail} /></View>
    </View>
  );
}

function Page({ at, plus }: { at: number; plus: number }) {
  const p = calendarPage(at, plus);
  // Hari Minggu merah, seperti kalender di rumah.
  const red = p.sunday && { color: Fixed.danger };
  return (
    <View style={styles.page}>
      <Text style={styles.small}>{p.month}</Text>
      <Text raw style={[styles.date, red]} maxFontSizeMultiplier={1}>{p.date}</Text>
      <Text style={[styles.day, red]}>{p.day}</Text>
    </View>
  );
}

// Sudut kirinya robek dulu, lalu lembarnya jatuh. Jatuh = makin lama makin cepat, jadi di sini memang bukan ease-out.
function Falling({ onDone, children }: { onDone: () => void; children: React.ReactNode }) {
  const rip = useSharedValue(0);
  const fall = useSharedValue(0);
  useEffect(() => {
    const rm = { reduceMotion: Motion.reduceMotion };
    rip.value = withTiming(1, { duration: 200, easing: Motion.easeOut, ...rm });
    fall.value = withSequence(
      withTiming(0, { duration: 170, ...rm }),
      withTiming(1, { duration: 520, easing: Easing.in(Easing.quad), ...rm }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(onDone);
      }),
    );
  }, [rip, fall, onDone]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, fall.value - 0.75) * 4,
    transform: [{ translateX: fall.value * 26 }, { translateY: rip.value * 5 + fall.value * 220 }, { rotate: `${rip.value * 9 + fall.value * 24}deg` }],
  }));
  return <Animated.View style={[styles.falling, style]} pointerEvents="none">{children}</Animated.View>;
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT },
  page: { position: 'absolute', top: 6, left: 0, width: WIDTH, height: HEIGHT - 6, alignItems: 'center', justifyContent: 'flex-end', paddingTop: 14, paddingBottom: 7, borderRadius: 4, backgroundColor: Fixed.field, ...outline },
  under: { backgroundColor: Fixed.cream },
  small: { fontSize: 13, lineHeight: 16, fontWeight: '800', color: Fixed.ink },
  date: { fontSize: 54, lineHeight: 58, fontWeight: '900', letterSpacing: -2, color: Fixed.ink },
  day: { fontSize: 14, lineHeight: 18, fontWeight: '900', color: Fixed.ink },
  binding: { position: 'absolute', top: 0, left: -3, right: -3, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.ink },
  nail: { width: 8, height: 8, borderRadius: 4, backgroundColor: Fixed.yellow },
  falling: { ...StyleSheet.absoluteFill, transformOrigin: 'right top' },
});
