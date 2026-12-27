import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import NameCup from '@/components/name-cup';
import Skeleton from '@/components/skeleton';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useFadingColor } from '@/hooks/use-fading-color';
import type { StatusView } from '@/lib/cafe-status';
import { DAY_NAMES, Hours } from '@/lib/cafe-time';

const STRIPES = 9;
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Senin dulu, Minggu terakhir.
const range = (h: Hours[number]) => (!h ? 'Libur' : h.open === h.close ? '24 jam' : `${h.open.replace(':', '.')}–${h.close.replace(':', '.')}`);

// Muka kafe: jam buka di kaca pintu, papan statusnya tergantung, dan jendelanya menyala selama kafe buka.
export default function Storefront({ view, hours, loading }: { view: StatusView | null; hours: Hours | null; loading?: boolean }) {
  const t = useT();
  // HP sempit: nama hari disingkat, supaya jamnya tetap satu baris.
  const narrow = useWindowDimensions().width < 350;
  const phase = useDayPhase();
  const today = new Date(Date.now() + 7 * 3_600_000).getUTCDay();
  const swing = useSharedValue(0);
  const title = view?.title;
  useEffect(() => {
    if (!title) return;
    swing.value = -7;
    swing.value = withSpring(0, { damping: 4, stiffness: 70, mass: 1, reduceMotion: Motion.reduceMotion });
  }, [title, swing]);
  // Tendanya digulung turun saat halaman dibuka, seperti kafe yang mau mulai.
  const roll = useSharedValue(0);
  useEffect(() => {
    roll.value = withDelay(80, withSpring(1, Motion.springSoft), Motion.reduceMotion);
  }, [roll]);
  const awning = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.2 + roll.value * 0.8 }] }));
  // Lampunya menyala pelan begitu kafenya diketahui buka.
  const lamp = useFadingColor(view?.open ? '#FFE68A' : Fixed.purple);
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  return (
    <View>
      <Animated.View style={[styles.awning, awning]}>
        {Array.from({ length: STRIPES }, (_, i) => <View key={i} style={[styles.stripe, i % 2 === 0 && { backgroundColor: Fixed.pink }]} />)}
      </Animated.View>
      <View style={styles.front}>
        <View style={styles.door}>
          <View style={styles.glass}>
            <Text style={styles.opening} accessibilityRole="header">Jam buka</Text>
            {loading ? (
              <View accessible accessibilityLabel={t('Memuat kafe...')}>{WEEK.map((d) => <Skeleton key={d} style={styles.hourWait} />)}</View>
            ) : hours ? (
              WEEK.map((d) => (
                <View key={d} style={[styles.hour, d === today && styles.today]}>
                  <Text raw style={[styles.hourText, d === today && styles.bold]}>{narrow ? t(DAY_NAMES[d]).slice(0, 3) : t(DAY_NAMES[d])}</Text>
                  <Text style={[styles.hourText, d === today && styles.bold]}>{range(hours[d])}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.hourText}>Belum bisa dimuat. Tarik ke bawah untuk mencoba lagi.</Text>
            )}
          </View>
          <View style={styles.handle} />
        </View>
        <View style={styles.side}>
          {view && (
            <Animated.View style={[styles.hang, hang]}>
              <View style={styles.strings}><View style={styles.string} /><View style={styles.string} /></View>
              <View style={[styles.board, !view.open && { backgroundColor: Fixed.field }]}>
                <Text style={styles.status}>{view.title}</Text>
                {view.crowd && <Text style={styles.crowd}>{view.crowd === 'Sepi' ? 'Lagi sepi' : view.crowd === 'Sedang' ? 'Lumayan ramai' : 'Lagi ramai'}</Text>}
              </View>
            </Animated.View>
          )}
          <Animated.View style={[styles.window, lamp]}>
            {view?.open ? <NameCup rise scale={0.66} name="Siko Kopi" phase={phase} /> : <Ionicons name="moon" size={34} color={Fixed.cream} style={{ marginBottom: 22 }} />}
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
const styles = StyleSheet.create({
  awning: { transformOrigin: 'top', flexDirection: 'row', marginHorizontal: -20, marginTop: -3 },
  stripe: { flex: 1, height: 44, marginLeft: -3, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, backgroundColor: Fixed.field, ...outline },
  front: { flexDirection: 'row', gap: 14, marginTop: 12 },
  door: { flex: 1.28, padding: 8, paddingBottom: 30, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: Fixed.orange, ...outline, borderBottomWidth: 0 },
  glass: { paddingHorizontal: 5, paddingVertical: 8, borderRadius: 4, backgroundColor: '#E6F6FF', ...outline },
  opening: { marginLeft: 5, marginBottom: 4, fontSize: 17, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  hour: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, paddingHorizontal: 5, paddingVertical: 3, borderRadius: 5 },
  hourWait: { height: 16, marginHorizontal: 5, marginVertical: 4 },
  today: { backgroundColor: Fixed.yellow },
  hourText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: Fixed.ink, fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '900' },
  handle: { position: 'absolute', right: 14, bottom: 9, width: 34, height: 9, borderRadius: 5, backgroundColor: Fixed.ink },
  side: { flex: 1, justifyContent: 'space-between' },
  hang: { transformOrigin: 'top' },
  strings: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -12, marginHorizontal: 20 },
  string: { width: 3, height: 26, backgroundColor: Fixed.ink },
  board: { padding: 10, borderRadius: 8, backgroundColor: Fixed.yellow, ...outline },
  status: { fontSize: 18, lineHeight: 22, fontWeight: '900', letterSpacing: -0.2, color: Fixed.ink },
  crowd: { marginTop: 1, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
  window: { height: 116, marginTop: 14, marginBottom: 22, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 6, ...outline },
});
