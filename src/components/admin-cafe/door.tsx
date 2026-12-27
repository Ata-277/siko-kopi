import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import Brutal from '@/components/brutal';
import SwitchRow from '@/components/switch-row';
import { Text } from '@/components/text';
import { Btn, Notice } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useFadingColor } from '@/hooks/use-fading-color';
import { useWanted } from '@/hooks/use-wanted';
import { CafeInfo, CafeStatus, saveCafeInfo } from '@/lib/cafe-api';
import { describeStatus } from '@/lib/cafe-status';
import { clockWib, dayLabel } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';

interface Face { title: string; detail: string; open: boolean }

// Judulnya sama dengan yang dibaca pelanggan di Beranda; penjelasannya untuk yang menjaga kafe.
function faceOf(status: CafeStatus | null, paused: boolean, now: number): Face {
  if (paused || !status) return { title: paused ? 'Tutup sementara' : 'Menerima pesanan', detail: paused ? 'Pesanan baru ditolak sampai kamu buka lagi.' : 'Jam bukanya belum terbaca.', open: !paused };
  const { title, open } = describeStatus({ ...status, is_paused: false }, now);
  if (open) return { title, detail: status.active_orders ? `${status.active_orders} pesanan berjalan` : 'Belum ada pesanan berjalan', open };
  const next = status.opens_at ? new Date(status.opens_at).getTime() : null;
  return { title, detail: next ? `Buka ${dayLabel(next, now).toLowerCase()} jam ${clockWib(next)}, sesuai jam buka.` : 'Jam buka berikutnya belum diatur.', open };
}

// Papan buka/tutup di pintu kafe, dan sakelar terima antar di bawahnya.
export default function CafeDoor({ info, status, onChanged }: { info: CafeInfo; status: CafeStatus | null; onChanged: () => Promise<void> }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const pause = useWanted(info.is_paused, info);
  const delivery = useWanted(!info.delivery_paused, info);
  const paused = info.is_paused;
  const face = faceOf(status, paused, Date.now());
  // Lampu kafe: dindingnya menggelap selama tutup.
  const wall = useFadingColor(face.open ? Fixed.lilac : Fixed.purple);

  const flip = async () => {
    if (!paused && !(await confirmAction('Tutup sementara?', 'Pelanggan tidak bisa memesan sampai kamu buka lagi. Pesanan yang sudah masuk tetap jalan.', 'Tutup'))) return;
    await pause.run(async () => {
      await saveCafeInfo(info.branch_id, { is_paused: !paused });
      await onChanged();
    });
  };
  const toggleDelivery = async (on: boolean) => {
    if (await delivery.run(() => saveCafeInfo(info.branch_id, { delivery_paused: !on }), on)) onChanged();
  };

  return (
    <View>
      <Animated.View style={[styles.wall, wall]}>
        <Board face={face} />
        <Btn title={paused ? 'Buka lagi' : 'Tutup sementara'} icon={paused ? 'sunny' : 'moon'} bg={paused ? STAGE.ready : face.open ? Fixed.pink : Senja.field} busy={pause.busy} style={styles.flip} onPress={flip} />
      </Animated.View>
      <Notice text={pause.error} />
      <Brutal innerStyle={styles.delivery}>
        <SwitchRow
          title="Terima pesanan antar"
          hint={delivery.shown ? 'Matikan saat hujan deras atau kurir penuh.' : 'Dijeda. Pelanggan masih bisa ambil sendiri.'}
          value={delivery.shown}
          onChange={toggleDelivery}
        />
      </Brutal>
      <Notice text={delivery.error} />
    </View>
  );
}

// Dibalik saat statusnya berubah: menyempit, tulisannya berganti, lalu terbuka lagi sambil berayun.
function Board({ face }: { face: Face }) {
  const [shown, setShown] = useState(face);
  const turn = useSharedValue(1);
  const swing = useSharedValue(0);
  const same = shown.title === face.title && shown.open === face.open;
  useEffect(() => {
    if (same) return;
    turn.value = withTiming(0, { duration: Motion.duration.swap, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }, () => {
      'worklet';
      scheduleOnRN(setShown, face);
    });
    // Penjelasannya boleh berganti tanpa membalik papannya.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [same, face.title, turn]);
  useEffect(() => {
    turn.value = withTiming(1, { duration: Motion.duration.base, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    swing.value = -8;
    swing.value = withDelay(60, withSpring(0, { damping: 4, stiffness: 70, mass: 1, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [shown.title, turn, swing]);
  const hang = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.value}deg` }] }));
  const flip = useAnimatedStyle(() => ({ transform: [{ scaleX: turn.value }] }));
  const { title, detail, open } = same ? face : shown;
  const string = { backgroundColor: open ? Fixed.ink : Fixed.cream };
  return (
    <Animated.View style={[fixed.hang, hang]} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${face.title}. ${face.detail}`}>
      <View style={fixed.strings}><View style={[fixed.string, string]} /><View style={[fixed.string, string]} /></View>
      <Animated.View style={[fixed.board, open && { backgroundColor: Fixed.yellow }, flip]}>
        <Text style={fixed.title}>{title}</Text>
        <Text style={fixed.detail}>{detail}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const fixed = StyleSheet.create({
  // Talinya mulai dari balik tepi dinding, jadi ujungnya tidak terlihat saat berayun.
  hang: { alignSelf: 'center', width: 268, marginTop: -14, transformOrigin: 'top' },
  strings: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 34 },
  string: { width: 3, height: 40 },
  board: { minHeight: 92, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  title: { fontSize: 25, lineHeight: 31, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center', color: Fixed.ink },
  detail: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '700', textAlign: 'center', color: Fixed.ink },
});

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wall: { overflow: 'hidden', marginHorizontal: -16, paddingBottom: 18, marginBottom: 14, alignItems: 'center', borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink },
  flip: { width: 268, marginTop: 16 },
  delivery: { paddingHorizontal: 14, paddingVertical: 8 },
});
