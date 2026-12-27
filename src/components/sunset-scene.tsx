import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import OpenSign from '@/components/open-sign';
import { Rope } from '@/components/sky-line';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { colorAt, Fixed, isDarkSky, SKY } from '@/constants/senja';
import { ThemeScope, usePalette, useThemeMode } from '@/context/theme';
import { useFadingColor } from '@/hooks/use-fading-color';
import type { DayPhase } from '@/lib/day-phase';

interface SunsetSceneProps {
  phase: DayPhase;
  greeting: string;
  greetingSize: number;
  tagline: string;
}

const SEA = 34;
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const STARS = [
  { left: '62%', top: 78, size: 4 },
  { left: '70%', top: 128, size: 3 },
  { left: '92%', top: 70, size: 5 },
  { left: '95%', top: 134, size: 3 },
] as const;
// Garis tengah matahari, dan seberapa banyak yang terlihat di atas laut.
const SUN: Record<DayPhase, { size: number; up: number }> = {
  pagi: { size: 104, up: 46 },
  siang: { size: 64, up: 78 },
  sore: { size: 116, up: 66 },
  malam: { size: 64, up: 78 },
};
const VIVID_SEA: Record<DayPhase, string> = { pagi: Fixed.pink, siang: '#4FB3E8', sore: Fixed.orange, malam: '#6A56F0' };
const ropeAt = (t: number) => 3 + 6 * t + 30 * t * (1 - t);

// Langit di atas Beranda: sapaan, papan buka/tutup di tali, dan matahari logo di atas laut.
export default function SunsetScene({ phase, ...text }: SunsetSceneProps) {
  const mode = useThemeMode();
  // Mode gelap: laut dan bintangnya ikut berwarna cerah.
  return (
    <ThemeScope mode={isDarkSky(mode, phase) ? 'dark' : 'light'}>
      <Scene phase={phase} sky={SKY[mode][phase]} vivid={mode === 'dark'} {...text} />
    </ThemeScope>
  );
}

function Scene({ phase, sky, vivid, greeting, greetingSize, tagline }: SunsetSceneProps & { sky: string; vivid: boolean }) {
  const Senja = usePalette();
  const dark = useThemeMode() === 'dark';
  const [width, setWidth] = useState(0);
  const sea = (vivid ? VIVID_SEA : { pagi: Fixed.lilac, siang: '#4FB3E8', sore: Fixed.orange, malam: '#3B2557' })[phase];
  const sign = Math.min(248, width - 136);
  const skyStyle = useFadingColor(sky);
  return (
    <Animated.View style={[{ overflow: 'hidden' }, skyStyle]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {phase === 'malam' && STARS.map((s, i) => <View key={s.left} style={[styles.star, { left: s.left, top: s.top, width: s.size, height: s.size }, vivid && { backgroundColor: colorAt(i, Fixed) }]} />)}
      <Sun key={phase} phase={phase} />
      <View style={[styles.sea, { backgroundColor: sea, borderColor: Senja.ink }]}>
        <View style={[styles.wave, { left: '6%', width: '34%' }]} />
        <View style={[styles.wave, { right: '7%', width: '28%', top: 18 }]} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.greeting, { fontSize: greetingSize, color: dark ? Fixed.yellow : Fixed.ink }]} numberOfLines={1} accessibilityRole="header">{greeting}</Text>
        <Text style={[styles.tagline, { color: Senja.ink }]}>{tagline}</Text>
      </View>
      <View style={styles.line}>
        {width > 0 && (
          <>
            <Rope width={width} y={ropeAt} />
            <View style={{ marginLeft: 16 }}><OpenSign width={sign} ropeY={(x) => ropeAt((x + 16) / width)} /></View>
          </>
        )}
      </View>
    </Animated.View>
  );
}

// Matahari bergaris dari logo; malam jadi bulan. Terbit dari laut saat Beranda dibuka.
function Sun({ phase }: { phase: DayPhase }) {
  const { ink } = usePalette();
  const { size, up } = SUN[phase];
  const night = phase === 'malam';
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.value = withDelay(120, withSpring(1, Motion.springSoft));
  }, [rise]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - rise.value) * up }] }), [up]);
  return (
    <Animated.View style={[{ position: 'absolute', right: 22 + (104 - size) / 2, bottom: SEA + up - size, width: size, height: size }, style]}>
      {phase === 'siang' && RAYS.map((deg) => <View key={deg} style={[styles.ray, { left: size / 2 - 2, top: size / 2 - 4, backgroundColor: ink, transform: [{ rotate: `${deg}deg` }, { translateY: -size / 2 - 9 }] }]} />)}
      <View style={[styles.disc, { borderRadius: size / 2 }, night && { backgroundColor: Fixed.cream }]}>
        {night ? (
          <>
            <View style={[styles.crater, { left: 11, top: 26, width: 14, height: 14 }]} />
            <View style={[styles.crater, { left: 36, top: 38, width: 10, height: 10 }]} />
          </>
        ) : (
          <>
            <View style={[styles.band, { height: size, top: Math.min(up, size) * 0.42, backgroundColor: Fixed.orange }]} />
            <View style={[styles.band, { height: size, top: Math.min(up, size) * 0.7, backgroundColor: Fixed.pink }]} />
          </>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  words: { paddingHorizontal: 16, paddingTop: 14 },
  greeting: { lineHeight: 38, fontWeight: '900', letterSpacing: -0.5 },
  tagline: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  line: { marginTop: 10, minHeight: 84, paddingBottom: 16 },
  star: { position: 'absolute', borderRadius: 3, backgroundColor: Fixed.cream },
  disc: { flex: 1, overflow: 'hidden', borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
  band: { position: 'absolute', left: 0, right: 0, borderTopWidth: 3, borderColor: Fixed.ink },
  crater: { position: 'absolute', borderRadius: 8, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.bg },
  ray: { position: 'absolute', width: 4, height: 8, borderRadius: 2 },
  sea: { position: 'absolute', left: 0, right: 0, bottom: 0, height: SEA, borderTopWidth: 3 },
  wave: { position: 'absolute', top: 9, height: 3, borderRadius: 2, backgroundColor: Fixed.cream },
});
