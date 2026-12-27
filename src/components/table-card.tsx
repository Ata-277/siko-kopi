import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import Bump from '@/components/bump';
import LeaveTable from '@/components/leave-table';
import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Metric } from '@/constants/senja';
import { useT } from '@/context/language';
import { TABLE_STATE, tableCode, TableId, TABLES } from '@/lib/cafe-map';
import { clockWib } from '@/lib/cafe-time';
import { routes } from '@/lib/routes';
import type { TableStatus } from '@/lib/tables-api';

// Kartu nomor meja yang berdiri di mejanya, dibawa ke depan.
export default function TableCard({ id, status, onClose, onChanged, onTake, taking }: { id: TableId; status?: TableStatus; onClose: () => void; onChanged: () => void; onTake: (code: string) => void; taking: boolean }) {
  const t = useT();
  const { label, seats, place } = TABLES[id];
  const room = id === 'RUANG-MEETING';
  const up = useSharedValue(0);
  useEffect(() => {
    up.value = withSpring(1, Motion.springSoft);
  }, [up]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, up.value * 1.6), transform: [{ translateY: (1 - up.value) * 36 }] }));
  return (
    <Animated.View style={[styles.card, style]} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <View style={styles.plate}>{room ? <Ionicons name="people" size={30} color={Fixed.ink} /> : <Text raw style={[styles.number, label.length > 4 && { fontSize: 17 }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{label}</Text>}</View>
        <View style={styles.words}>
          <SwapText text={room ? 'Meeting room' : seats > 1 ? `Meja untuk ${seats} orang` : 'Meja untuk 1 orang'} style={styles.title} heading />
          <SwapText text={room ? `${place} Muat ${seats} orang.` : place} style={styles.place} />
          {status && (
            <View style={styles.state}>
              <Bump on={status.state} style={[styles.pill, { backgroundColor: status.mine ? Fixed.yellow : TABLE_STATE[status.state].color }]}><Text style={styles.pillText}>{status.mine ? 'Mejamu' : TABLE_STATE[status.state].text}</Text></Bump>
              {status.next_at && <Text style={styles.next}>{`Dipesan jam ${clockWib(status.next_at)}`}</Text>}
            </View>
          )}
        </View>
        <Pressable onPress={onClose} hitSlop={10} style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={t('Tutup kartu meja')}>
          <Ionicons name="close" size={22} color={Fixed.ink} />
        </Pressable>
      </View>
      {status?.mine ? (
        <LeaveTable key={status.code} code={status.code} onDone={onChanged} />
      ) : room ? (
        <Btn title="Reservasi ruangan" icon="calendar" style={styles.action} onPress={() => router.push(routes.reservationAt(tableCode(id)))} />
      ) : (
        <View style={styles.actions}>
          {(!status || status.state === 'free') && <Btn title="Pilih meja ini" busy={taking} style={{ flex: 1 }} onPress={() => onTake(tableCode(id))} />}
          {status && <Btn title={status.state === 'free' ? 'Reservasi' : 'Reservasi untuk nanti'} bg={Fixed.field} style={{ flex: 1 }} onPress={() => router.push(routes.reservationAt(tableCode(id)))} />}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 16, borderWidth: Metric.border, borderColor: Fixed.ink, backgroundColor: Fixed.cream },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  plate: { width: 78, height: 58, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: Metric.border, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
  number: { fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  words: { flex: 1, minHeight: 58 },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: Fixed.ink },
  place: { marginTop: 1, fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.ink },
  close: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12, marginRight: 4 },
  state: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  pill: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: 7, borderWidth: 2, borderColor: Fixed.ink },
  pillText: { fontSize: 13, lineHeight: 18, fontWeight: '900', color: Fixed.ink },
  next: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Fixed.ink },
  action: { marginTop: 12, marginRight: 4 },
});
