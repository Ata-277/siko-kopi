import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useT } from '@/context/language';
import { useStyles } from '@/context/theme';
import { fetchReservations, Reservation } from '@/lib/cafe-api';
import { tableName } from '@/lib/cafe-map';
import { clockWib, dayLabel } from '@/lib/cafe-time';
import { fetchGroup, Group } from '@/lib/group-api';
import { routes } from '@/lib/routes';
import { scannedTable } from '@/lib/table-session';

// Meja yang sudah di-scan, grup yang masih buka, dan reservasi terdekat. Gagal dimuat = papannya tampil polos, tetap bisa dibuka.
function usePlans() {
  const userId = useAuth().user?.id;
  const [plans, setPlans] = useState<{ table: string | null; group: Group | null; booking: Reservation | null }>({ table: null, group: null, booking: null });
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const table = scannedTable()?.table ?? null;
      setPlans((p) => (userId ? { ...p, table } : { table, group: null, booking: null }));
      if (!userId) return;
      Promise.all([fetchGroup().catch(() => null), fetchReservations().catch(() => [])]).then(([group, list]) => {
        if (!active) return;
        const now = new Date().toISOString();
        const next = list.filter((r) => (r.status === 'pending' || r.status === 'confirmed') && new Date(r.starts_at).toISOString() > now);
        next.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        setPlans({ table, group: group?.status === 'open' ? group : null, booking: next[0] ?? null });
      });
      return () => {
        active = false;
      };
    }, [userId]),
  );
  return plans;
}

// Tiga benda di atas meja kafe: stiker QR, nota yang dibagi, dan papan "sudah dipesan".
export default function VisitSigns() {
  const styles = useStyles(makeStyles);
  const { user, profile } = useAuth();
  const { table, group, booking } = usePlans();
  const name = profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || user?.email?.split('@')[0];
  const people = group?.members.length ?? 0;
  const at = booking ? new Date(booking.starts_at).getTime() : 0;
  return (
    <View style={styles.table}>
      <Sign title="Scan meja" hint={table ? tableName(table) : 'Pesan di meja'} to="scanTable" board={styles.qrBoard} foot={styles.pole}>
        <MiniQr />
      </Sign>
      <Sign
        title="Patungan"
        hint={people > 1 ? `${people} orang` : people ? 'Baru kamu' : 'Bareng teman'}
        to="group"
        board={styles.bill}
        foot={styles.tray}
        behind={<><View style={[styles.bill, styles.share, { backgroundColor: Fixed.pink, transform: [{ rotate: '-6deg' }] }]} /><View style={[styles.bill, styles.share, { backgroundColor: Fixed.lilac, transform: [{ rotate: '6deg' }] }]} /></>}>
        <Text raw style={styles.split}>÷{people > 1 ? people : ''}</Text>
      </Sign>
      <Sign
        title="Reservasi"
        hint={!booking ? 'Pesan tempat' : booking.status === 'pending' ? 'Dicek kafe' : `${dayLabel(at, Date.now()).split(', ').pop()} ${clockWib(at)}`}
        to="reservation"
        board={styles.tent}
        foot={styles.legs}>
        <View style={styles.fold} />
        {/* Papan reservasi selalu punya baris "a.n."; namanya terisi kalau mejanya sudah dipesan. */}
        <View style={styles.owner}>
          <Text style={styles.ownerText}>a.n.</Text>
          <View style={styles.line}>{booking && <Text raw style={styles.ownerText} numberOfLines={1}>{name}</Text>}</View>
        </View>
      </Sign>
    </View>
  );
}

interface SignProps {
  title: string;
  hint: string;
  to: 'scanTable' | 'group' | 'reservation';
  board: object;
  foot: object;
  behind?: React.ReactNode;
  children: React.ReactNode;
}

// Ditekan = bendanya terangkat dari meja.
function Sign({ title, hint, to, board, foot, behind, children }: SignProps) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const lift = useSharedValue(0);
  const move = (value: number) => (lift.value = withSpring(value, Motion.springPress));
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * lift.value }, { rotate: `${-3 * lift.value}deg` }] }));
  return (
    <Pressable
      style={styles.spot}
      onPress={() => router.push(routes[to])}
      onPressIn={() => move(1)}
      onPressOut={() => move(0)}
      accessibilityRole="button"
      accessibilityLabel={`${t(title)}, ${t(hint)}`}>
      <Animated.View style={style}>
        {behind}
        <View style={[styles.board, board]}>
          <View style={styles.picture}>{children}</View>
          <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{title}</Text>
          <Text style={styles.hint} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{hint}</Text>
        </View>
        <View style={[styles.foot, foot]} />
      </Animated.View>
    </Pressable>
  );
}

// Gambar kecil yang mirip kode QR; yang asli ada di meja.
const QR = ['1110111', '1010101', '1110111', '0001010', '1110101', '1010011', '1110110'];
function MiniQr() {
  return (
    <View style={{ padding: 3, backgroundColor: '#FFFFFF' }}>
      {QR.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {[...row].map((on, c) => <View key={c} style={{ width: 4, height: 4, backgroundColor: on === '1' ? Fixed.ink : '#FFFFFF' }} />)}
        </View>
      ))}
    </View>
  );
}

const outline = { borderWidth: 3, borderColor: Fixed.ink } as const;
// Bendanya selalu berwarna terang, seperti barang aslinya; tepinya mengikuti tema supaya tetap terlihat di meja gelap.
const makeStyles = (Senja: Palette) => StyleSheet.create({
  table: { flexDirection: 'row', gap: 10 },
  spot: { flex: 1, paddingTop: 13 },
  board: { height: 88, alignItems: 'center', paddingBottom: 6, justifyContent: 'flex-end', overflow: 'hidden', ...outline },
  picture: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, lineHeight: 18, fontWeight: '900', color: Fixed.ink },
  hint: { fontSize: 12, lineHeight: 15, fontWeight: '700', color: Fixed.ink },
  foot: { alignSelf: 'center', backgroundColor: Senja.ink },
  qrBoard: { borderRadius: 9, backgroundColor: Fixed.yellow },
  pole: { width: 48, height: 8, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  bill: { borderRadius: 2, backgroundColor: Fixed.field },
  share: { position: 'absolute', left: 4, right: 4, top: -7, height: 80, ...outline },
  tray: { width: '88%', height: 8, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  split: { fontSize: 32, lineHeight: 38, fontWeight: '900', color: Fixed.ink },
  tent: { borderTopLeftRadius: 4, borderTopRightRadius: 4, borderRadius: 4, backgroundColor: Fixed.cream },
  fold: { position: 'absolute', top: 0, left: 0, right: 0, height: 9, borderBottomWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.orange },
  legs: { width: '100%', height: 8, backgroundColor: 'transparent', borderLeftWidth: 7, borderRightWidth: 7, borderColor: Senja.ink },
  owner: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, alignSelf: 'stretch', paddingHorizontal: 9, marginTop: 12 },
  ownerText: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: Fixed.ink },
  line: { flex: 1, height: 20, borderBottomWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink },
});
