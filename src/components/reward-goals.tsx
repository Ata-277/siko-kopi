import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { SheetTitle } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { MISSION_TARGET, shelfPosition, tierOf, TIERS } from '@/lib/rewards';

const SLIPS = [Fixed.yellow, Fixed.pink, Fixed.lilac];
// Tiga struk yang harus terkumpul minggu ini.
export function Mission({ orders, seen }: { orders: number; seen: boolean }) {
  const dark = useThemeMode() === 'dark';
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const done = Math.min(orders, MISSION_TARGET);
  const left = MISSION_TARGET - done;
  return (
    <View>
      <SheetTitle>Misi minggu ini</SheetTitle>
      <View style={styles.mission}>
        <View style={styles.slips} accessible accessibilityLabel={t(`${done} dari ${MISSION_TARGET} pesanan`)}>
          {Array.from({ length: MISSION_TARGET }, (_, i) => (
            <View key={i}>
              <View style={[styles.slip, styles.blank, dark && { borderColor: SLIPS[i] }, i < done && { opacity: 0 }]} />
              {i < done && (
                <PopIn on={seen} order={i} style={StyleSheet.absoluteFill}>
                  <View style={[styles.slip, { transform: [{ rotate: `${[-4, 3, -2][i]}deg` }] }, dark && { backgroundColor: SLIPS[i] }]}>
                    <View style={styles.line} />
                    <View style={[styles.line, { width: '55%' }]} />
                    <Ionicons name="checkmark" size={24} color={Fixed.ink} />
                  </View>
                </PopIn>
              )}
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.strong}>{left > 0 ? `${left} pesanan lagi, voucher ${formatRupiah(15000)}` : `Voucher ${formatRupiah(15000)} sudah masuk dompet`}</Text>
          <Text style={[styles.text, { color: Senja.ink }]}>{left > 0 ? 'Dihitung ulang tiap Senin.' : 'Misi baru mulai Senin.'}</Text>
        </View>
      </View>
    </View>
  );
}

// Makin sering ngopi, makin besar gelasnya.
const MUGS = [
  { width: 30, height: 30, color: Fixed.cream },
  { width: 38, height: 40, color: '#D5D9E4' },
  { width: 46, height: 52, color: Fixed.yellow },
];

// Rak gelas langganan: papannya terisi seiring gelas yang diminum, dan tiap level punya gelasnya sendiri.
export function TierShelf({ cups, seen }: { cups: number; seen: boolean }) {
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  const tier = tierOf(cups);
  const part = shelfPosition(cups);
  const fill = useSharedValue(0);
  useEffect(() => {
    if (seen) fill.value = withDelay(200, withTiming(part, { duration: 700, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [fill, part, seen]);
  const filled = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const next = tier.next;
  return (
    <View>
      <SheetTitle>{`Level ${tier.name}`}</SheetTitle>
      <Text style={styles.text}>{next ? `${next.from - cups} gelas lagi jadi ${next.name}: ${next.perk}` : 'Kamu sudah di level tertinggi. Makasih sudah setia!'}</Text>
      <View style={styles.mugs}>
        {TIERS.map((x, i) => {
          const m = MUGS[i];
          const reached = cups >= x.from;
          // Di mode gelap garisnya sewarna gelasnya, jadi gelasnya menyala di atas lembar nila.
          const edge = dark && { borderColor: m.color };
          return (
            <View key={x.name} style={styles.third}>
              <PopIn on={seen} order={i} style={{ width: m.width + 12, height: m.height }}>
                <View style={[styles.handle, { height: m.height * 0.56, top: m.height * 0.18 }, !reached && styles.ghost, edge]} />
                <View style={[styles.mug, { width: m.width, backgroundColor: m.color }, !reached && styles.ghost, edge]} />
              </PopIn>
            </View>
          );
        })}
      </View>
      <View style={styles.plank} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: next?.from ?? tier.from, now: Math.min(cups, next?.from ?? tier.from) }}>
        <Animated.View style={[styles.fill, filled]} />
      </View>
      <View style={styles.labels}>
        {TIERS.map((x) => (
          <View key={x.name} style={styles.third}>
            <Text raw style={[styles.name, x.name === tier.name && styles.now]}>{x.name}</Text>
            <Text style={styles.small}>{`${x.from} gelas`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  mission: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4 },
  slips: { flexDirection: 'row', gap: 6 },
  slip: { width: 38, height: 54, paddingTop: 7, alignItems: 'center', gap: 4, borderRadius: 3, borderWidth: 2.5, borderColor: Senja.ink, backgroundColor: Fixed.field },
  blank: { borderWidth: 2, borderStyle: 'dashed', backgroundColor: 'transparent' },
  line: { width: '64%', height: 2, backgroundColor: Fixed.ink },
  strong: { fontSize: 17, lineHeight: 22, fontWeight: '900', letterSpacing: -0.2, color: Senja.ink },
  text: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  mugs: { flexDirection: 'row', alignItems: 'flex-end', height: 62, marginTop: 6 },
  third: { flex: 1, alignItems: 'center' },
  mug: { height: '100%', borderRadius: 5, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, borderWidth: 3, borderColor: Senja.ink },
  handle: { position: 'absolute', right: 0, width: 22, borderRadius: 11, borderWidth: 3, borderColor: Senja.ink },
  ghost: { borderWidth: 2, borderStyle: 'dashed', backgroundColor: Senja.cream },
  plank: { height: 16, borderRadius: 4, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.field, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Fixed.orange },
  labels: { flexDirection: 'row', marginTop: 6 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: Senja.ink },
  now: { color: Senja.title, fontWeight: '900', textDecorationLine: 'underline' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.ink },
});
