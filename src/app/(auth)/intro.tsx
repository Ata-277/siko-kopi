import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SwapText } from '@/components/auth-form';
import LanguageChips from '@/components/language-chips';
import NameCup from '@/components/name-cup';
import Rise from '@/components/rise';
import SkyLine from '@/components/sky-line';
import { Text } from '@/components/text';
import ThemeToggle from '@/components/theme-toggle';
import { Btn } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, isDarkSky, Palette, SKY } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { ThemeScope, usePalette, useStyles, useThemeMode } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useFadingColor } from '@/hooks/use-fading-color';
import { PHASE_TAGLINE } from '@/lib/day-phase';

const STARS = [
  { left: '8%', top: '62%', size: 5 },
  { left: '17%', top: '44%', size: 3 },
  { left: '82%', top: '45%', size: 4 },
  { left: '91%', top: '56%', size: 5 },
  { left: '66%', top: '49%', size: 3 },
] as const;

export default function IntroScreen() {
  const { continueAsGuest } = useAuth();
  const phase = useDayPhase();
  const now = phase ?? 'sore';
  const mode = useThemeMode();
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { height, width } = useWindowDimensions();
  const sky = SKY[mode][now];
  const darkSky = isDarkSky(mode, now);
  // Gelas mengisi langit yang tersisa di HP tinggi, dan mengecil supaya kedua tombol tetap terlihat di HP pendek.
  const scale = Math.min(2.2, Math.max(0.95, (height - 530) / 146));
  const skyStyle = useFadingColor(sky, !!phase);

  return (
    <Animated.View style={[styles.root, skyStyle]}>
      <StatusBar style={darkSky ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false}>
        <ThemeScope mode={darkSky ? 'dark' : 'light'}>
          <View style={{ flexGrow: 1 }}>
            {phase === 'sore' && <Dusk />}
            <SafeAreaView style={styles.sky} edges={['top']}>
              {now === 'malam' && STARS.map((s) => <View key={s.left} style={[styles.star, { left: s.left, top: s.top, width: s.size, height: s.size }]} />)}
              <View style={styles.settings}>
                <LanguageChips />
                <ThemeToggle />
              </View>
              <SwapText heading style={[styles.greeting, { fontSize: Math.min(42, (width - 40) / 8), color: darkSky ? Fixed.yellow : Fixed.ink }]} text={phase ? `Selamat ${phase}!` : 'Halo!'} />
              <SwapText style={[styles.tagline, { color: darkSky ? Fixed.cream : Fixed.ink }]} text={phase ? PHASE_TAGLINE[phase] : ' '} />
              <View style={{ marginLeft: (Math.min(width, 560) - width) / 2 - 20 }}><SkyLine phase={phase} width={width} /></View>
              <View style={styles.cup}>
                <NameCup rise name="Siko Kopi" phase={phase} scale={scale} />
              </View>
            </SafeAreaView>
          </View>
        </ThemeScope>

        {/* Meja kasir yang sama dengan layar masuk. */}
        <View style={styles.counter}>
          <SafeAreaView style={styles.column} edges={['bottom']}>
            <Rise index={1}>
              <Text style={styles.title}>Pesan dari HP, bayar di kasir</Text>
              <Text style={styles.body}>Kami kabari begitu kopimu siap.</Text>
            </Rise>
            <Rise index={3}><Btn title="Masuk atau daftar" style={{ marginTop: 18 }} onPress={() => router.push('/login')} /></Rise>
            <Rise index={5}><Btn title="Lihat menu dulu tanpa daftar" bg={Senja.field} style={{ marginTop: 12 }} onPress={() => { continueAsGuest(); router.replace('/'); }} /></Rise>
          </SafeAreaView>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

// Langit sore: pita warna dari matahari di logo, naik dari balik meja kasir.
function Dusk() {
  // Mode gelap: sedikit lebih dalam dari siang hari, tapi tetap menyala.
  const dark = useThemeMode() === 'dark';
  const orange = dark ? '#E0561F' : Fixed.orange;
  const horizon = dark ? '#F59A23' : Fixed.yellow;
  const up = useSharedValue(0);
  useEffect(() => {
    up.value = withTiming(1, { duration: 700, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [up]);
  const rising = useAnimatedStyle(() => ({ transform: [{ translateY: `${(1 - up.value) * 100}%` }] }));
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '46%', backgroundColor: orange }, rising]}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%', backgroundColor: horizon }} />
      </Animated.View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  root: { flex: 1 },
  sky: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12 },
  settings: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Ukuran huruf mengikuti lebar layar, supaya "Good afternoon!" tetap satu baris.
  greeting: { marginTop: 24, lineHeight: 46, fontWeight: '900', letterSpacing: -1 },
  tagline: { marginTop: 4, marginBottom: 12, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  star: { position: 'absolute', borderRadius: 3, backgroundColor: Fixed.cream },
  cup: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end' },
  counter: { borderTopWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 },
  title: { fontSize: 22, lineHeight: 27, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  body: { marginTop: 4, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.inkSoft },
});
