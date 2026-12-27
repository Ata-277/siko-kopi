import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SwapText } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import CafePlan from '@/components/cafe-plan';
import CafeScene from '@/components/cafe-scene';
import LiftPanel from '@/components/lift-panel';
import TableCard from '@/components/table-card';
import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { layoutShift, Motion } from '@/constants/motion';
import { Fixed, Metric } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useCart } from '@/context/cart-context';
import { useConfig } from '@/context/config-context';
import { ThemeScope } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useTableStatus } from '@/hooks/use-table-status';
import { CAFE_3D_URL, CafeView, chooseScene, FlatReason, SceneMessage, TABLE_IDS, TABLE_STATE, tableCode, TableId, TABLES } from '@/lib/cafe-map';
import type { DayPhase } from '@/lib/day-phase';
import { routes } from '@/lib/routes';
import { showMessage } from '@/lib/confirm';
import { setScannedTable } from '@/lib/table-session';
import { TableState, takeTable } from '@/lib/tables-api';

// Pilihan 3D atau gambar diingat, termasuk kalau HP-nya ternyata berat membuka 3D.
const PREF = 'kafe:tampilan';
type Pref = '3d' | '2d' | 'berat';

// Langit di belakang gambarnya, senada dengan langit di halaman 3D-nya.
const SKY: Record<DayPhase, string> = { pagi: '#CFE3EC', siang: '#9ED0F2', sore: '#D9809A', malam: '#24345F' };
const WHY: Record<Exclude<FlatReason, null>, string> = {
  offline: 'Kamu lagi offline, jadi ini versi gambarnya.',
  failed: 'Kafe 3D belum bisa dibuka. Ini versi gambarnya.',
  slow: 'HP-mu berat membuka versi 3D, jadi kami pakai gambar.',
};

const ZOOM_HINT = Platform.OS === 'web' ? 'Geser untuk memutar, gulir atau cubit untuk mendekat.' : 'Geser untuk memutar, cubit untuk mendekat.';

export default function CafeMapScreen() {
  const phase = useDayPhase();
  const [pref, setPref] = useState<Pref | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(PREF).then((v) => setPref(v === '2d' || v === 'berat' ? v : '3d'), () => setPref('3d'));
  }, []);
  if (!phase || !pref) return <View style={{ flex: 1, backgroundColor: SKY[phase ?? 'malam'] }} />;
  // Langitnya selalu berwarna, jadi tombol dan kartunya memakai warna terang di kedua mode.
  return <ThemeScope mode="light"><CafeMap phase={phase} start={pref} /></ThemeScope>;
}

function CafeMap({ phase, start }: { phase: DayPhase; start: Pref }) {
  const { isOnline } = useConfig();
  const reduced = useReducedMotion();
  const [pref, setPref] = useState(start);
  const [view, setView] = useState<CafeView>('luar');
  const [picked, setPicked] = useState<TableId | null>(null);
  const [scene, setScene] = useState({ ready: false, failed: false, loaded: 0 });
  const { tables, reload } = useTableStatus();
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { branch } = useCafe();
  const userId = useAuth().user?.id;
  const { totalItems } = useCart();
  const [taking, setTaking] = useState(false);
  // Sama seperti habis scan: mejanya terkunci, lalu lanjut ke keranjang atau menu.
  const take = async (code: string) => {
    setTaking(true);
    const got = await takeTable(branch?.id, !!userId, code);
    setTaking(false);
    if ('error' in got) {
      reload();
      showMessage('Meja ini belum bisa dipakai', got.error);
      return;
    }
    setScannedTable(got.code);
    if (back && router.canGoBack()) router.back();
    else if (totalItems > 0) router.replace(routes.cart);
    else router.dismissTo(routes.menu);
  };
  const statusOf = (id: TableId) => tables?.find((s) => s.code === tableCode(id));
  const states = Object.fromEntries(TABLE_IDS.map((id) => [id, statusOf(id)?.state])) as Partial<Record<TableId, TableState>>;
  const sceneStatus = JSON.stringify(tables ? Object.fromEntries(TABLE_IDS.map((id) => [id, TABLE_STATE[states[id] ?? 'free'].scene])) : {});
  const { flat, reason } = chooseScene({ url: CAFE_3D_URL, online: isOnline || scene.ready, flat: pref === '2d', failed: scene.failed, slow: pref === 'berat' });

  const keep = useCallback((next: Pref) => {
    setPref(next);
    setScene({ ready: false, failed: false, loaded: 0 });
    AsyncStorage.setItem(PREF, next).catch(() => {});
  }, []);
  const onMessage = useCallback((m: SceneMessage) => {
    if (m.type === 'siap') setScene({ ready: true, failed: false, loaded: 1 });
    else if (m.type === 'muat') setScene((s) => (s.ready ? s : { ...s, loaded: m.v }));
    else if (m.type === 'gagal') setScene({ ready: false, failed: true, loaded: 0 });
    else if (m.type === 'lambat') keep('berat');
    else {
      setPicked(m.id);
      if (m.id) setView(TABLES[m.id].view);
    }
  }, [keep]);
  const changeView = (next: CafeView) => {
    setPicked(null);
    setView(next);
  };

  const live = !flat && scene.ready;
  const hint = !flat && !scene.ready ? 'Membuka kafe 3D…' : view !== 'luar' ? 'Ketuk mejanya untuk lihat tempatnya.' : flat ? 'Pilih lantai untuk lihat mejanya.' : ZOOM_HINT;
  return (
    <View style={{ flex: 1, backgroundColor: SKY[phase] }}>
      {!live && <SafeAreaView style={styles.plan}><CafePlan phase={phase} view={view} picked={picked} tags={flat} states={states} onPick={setPicked} /></SafeAreaView>}
      {!flat && <CafeScene phase={phase} view={view} picked={picked} ready={scene.ready} reduced={reduced} status={sceneStatus} onMessage={onMessage} />}

      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.header} pointerEvents="box-none">
          <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.cafe))}>
            <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
          </Brutal>
          <View style={styles.sign}><Text style={styles.title} accessibilityRole="header" numberOfLines={1}>Keliling kafe</Text></View>
          <View style={{ flex: 1 }} pointerEvents="none" />
          {pref !== 'berat' && isOnline && !!CAFE_3D_URL && !scene.failed && (
            <Brutal bg={Fixed.cream} radius={10} offset={3} innerStyle={styles.mode} label={flat ? 'Pakai versi 3D' : 'Pakai versi gambar'} onPress={() => keep(flat ? '3d' : '2d')}>
              <Text raw style={styles.modeText}>{flat ? '3D' : '2D'}</Text>
            </Brutal>
          )}
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        <View style={styles.bottom} pointerEvents="box-none">
          <Animated.View layout={layoutShift} style={live ? styles.liftSide : styles.lift}><LiftPanel key={live ? '3d' : '2d'} row={!live} view={view} onChange={changeView} /></Animated.View>
          {picked ? (
            <View style={styles.foot}><TableCard id={picked} status={statusOf(picked)} onClose={() => setPicked(null)} onChanged={reload} onTake={take} taking={taking} /></View>
          ) : (
            <View style={[styles.foot, styles.strip]} pointerEvents={reason ? 'auto' : 'none'}>
              {!flat && !scene.ready && <Loaded value={scene.loaded} />}
              {reason && <Text style={styles.why}>{WHY[reason]}</Text>}
              <SwapText text={hint} style={styles.hint} />
              {(reason === 'slow' || (reason === 'failed' && !!CAFE_3D_URL)) && <Btn small title={reason === 'slow' ? 'Coba 3D lagi' : 'Coba lagi'} icon="refresh" bg={Fixed.yellow} style={styles.retry} onPress={() => keep('3d')} />}
            </View>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

// Garis di tepi atas kartu, terisi sesuai berkas yang sudah masuk.
function Loaded({ value }: { value: number }) {
  const fill = useSharedValue(0.04);
  useEffect(() => {
    fill.value = withTiming(Math.max(0.04, value), { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [fill, value]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return <View style={styles.track}><Animated.View style={[styles.fill, style]} /></View>;
}

const styles = StyleSheet.create({
  plan: { ...StyleSheet.absoluteFill, paddingTop: 70, paddingBottom: 136 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 14 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sign: { height: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 10, borderWidth: Metric.border, borderColor: Fixed.ink, backgroundColor: Fixed.cream },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  mode: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  modeText: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Fixed.ink },
  bottom: { gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  // Di layar lebar tetap selebar HP, di tengah.
  foot: { alignSelf: 'center', width: '100%', maxWidth: 480 },
  lift: { alignSelf: 'center' },
  liftSide: { alignSelf: 'flex-end' },
  strip: { overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, borderWidth: Metric.border, borderColor: Fixed.ink, backgroundColor: Fixed.cream },
  why: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Fixed.ink },
  hint: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.ink },
  retry: { alignSelf: 'flex-start', marginTop: 10 },
  track: { position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: 'rgba(30, 16, 36, 0.12)' },
  fill: { height: 5, backgroundColor: Fixed.orange, transformOrigin: 'left' },
});
