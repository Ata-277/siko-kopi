import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';

// Pita dari mesin label: hurufnya timbul satu per satu, seperti label di toples kafe.
// live = hurufnya dicetak saat diketik. off = kodenya tidak berlaku, pitanya pucat.
export default function CodeTape({ code, live, off }: { code: string; live?: boolean; off?: boolean }) {
  const styles = useStyles(makeStyles);
  const size = code.length > 11 ? 15 : code.length > 8 ? 18 : 22;
  return (
    <View style={[styles.tape, live && styles.tapeLive, off && styles.tapeOff]} accessible accessibilityLabel={`Kode ${code}`}>
      {code.split('').map((ch, i) => <Letter key={`${i}${ch}`} ch={ch} size={size} live={live} off={off} />)}
    </View>
  );
}

function Letter({ ch, size, live, off }: { ch: string; size: number; live?: boolean; off?: boolean }) {
  const styles = useStyles(makeStyles);
  const press = useSharedValue(live ? 0 : 1);
  useEffect(() => {
    press.value = withSpring(1, Motion.springSoft);
  }, [press]);
  const emboss = useAnimatedStyle(() => ({ opacity: Math.min(1, press.value * 2), transform: [{ scale: 1.6 - press.value * 0.6 }] }));
  return (
    <Animated.View style={[{ width: Math.round(size * 0.92), alignItems: 'center' }, emboss]}>
      <Text raw style={[styles.letter, { fontSize: size }, off && styles.letterOff]} maxFontSizeMultiplier={1}>{ch}</Text>
    </Animated.View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  tape: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', height: 40, paddingHorizontal: 9, borderRadius: 3, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.ink },
  // Di kartu gelap pitanya perlu tepi; di kartu merah muda sudah kontras.
  tapeLive: { borderColor: Senja.ink },
  tapeOff: { borderColor: Senja.ink, backgroundColor: 'transparent' },
  letter: { lineHeight: 30, fontWeight: '900', color: Fixed.field },
  letterOff: { color: Senja.ink },
});
