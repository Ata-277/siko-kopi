import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import CafeFrame, { CafeFrameHandle } from '@/components/cafe-frame';
import { Motion } from '@/constants/motion';
import { CAFE_3D_URL, CafeView, readMessage, SceneMessage, sceneUrl, TableId } from '@/lib/cafe-map';
import type { DayPhase } from '@/lib/day-phase';

export interface CafeSceneProps {
  phase: DayPhase;
  view: CafeView;
  picked: TableId | null;
  ready: boolean;
  reduced: boolean;
  // Status tiap meja dalam bahasa halaman 3D-nya, misalnya {"MEJA-K01":"dipakai"}. Teks, supaya hanya dikirim kalau berubah.
  status: string;
  onMessage: (message: SceneMessage) => void;
}

// Lewat dari ini dianggap gagal: internetnya terlalu lambat, gambarnya saja yang dipakai.
const PATIENCE_MS = 25_000;

// Kafe 3D dari Vercel. Tombol, kartu meja, dan pilihan lantainya tetap milik aplikasi; halamannya hanya menggambar.
export default function CafeScene({ phase, view, picked, ready, reduced, status, onMessage }: CafeSceneProps) {
  const frame = useRef<CafeFrameHandle>(null);
  // Alamatnya tetap selama layar terbuka. Ganti waktu cukup lewat pesan, tanpa memuat ulang.
  const [uri] = useState(() => sceneUrl(CAFE_3D_URL, phase, reduced));
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = withTiming(ready ? 1 : 0, { duration: 420, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [ready, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));

  const tell = useCallback((message: object) => frame.current?.tell(message), []);
  useEffect(() => {
    if (ready) tell({ type: 'lantai', v: view });
  }, [ready, view, tell]);
  useEffect(() => {
    if (ready) tell({ type: 'pilih', id: picked });
  }, [ready, picked, tell]);
  useEffect(() => {
    if (ready) tell({ type: 'waktu', v: phase });
  }, [ready, phase, tell]);
  useEffect(() => {
    if (ready) tell({ type: 'status', meja: JSON.parse(status) });
  }, [ready, status, tell]);
  // Pindah ke layar lain: kafenya berhenti digambar, baterainya tidak terpakai.
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      tell({ type: 'jeda', v: false });
      return () => tell({ type: 'jeda', v: true });
    }, [ready, tell]),
  );

  const fail = useCallback(() => onMessage({ type: 'gagal' }), [onMessage]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(fail, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [ready, fail]);

  const read = useCallback((text: string) => {
    const message = readMessage(text);
    if (message) onMessage(message);
  }, [onMessage]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents={ready ? 'auto' : 'none'}>
      <CafeFrame ref={frame} uri={uri} onText={read} onFail={fail} />
    </Animated.View>
  );
}
