import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Paper } from '@/components/order-ticket';
import RollingNumber from '@/components/rolling-number';
import { Text } from '@/components/text';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';
import { formatRupiah } from '@/data/products';
import type { Group, GroupItem } from '@/lib/group-api';
import { describeRacikan, MenuOption } from '@/lib/racikan';

interface GroupBillProps {
  group: Group;
  me: string;
  share: Record<string, number>;
  menuOptions: MenuOption[];
  busy: boolean;
  // Potongan atau tip ikut dibagi, jadi bagian orang tidak sama dengan harga menunya.
  adjusted: boolean;
  canRemove: (item: GroupItem) => boolean;
  onRemove: (item: GroupItem) => void;
}

// Satu bon untuk semua: pesanan dan bagian tiap orang. Selalu kertas terang, jadi tidak ikut tema.
export default function GroupBill({ group, me, share, menuOptions, busy, adjusted, canRemove, onRemove }: GroupBillProps) {
  const t = useT();
  const total = Object.values(share).reduce((n, x) => n + x, 0);
  return (
    <Paper still>
      {group.members.map((m, k) => (
        <Animated.View key={m.user_id} entering={fadeIn} exiting={fadeOut} layout={layoutShift}>
          {k > 0 && <Dash />}
          <View style={styles.row}>
            <Text style={styles.name}>{m.user_id === me ? `${m.name} (kamu)` : m.name}</Text>
            <RollingNumber value={share[m.user_id] ?? 0} format={formatRupiah} style={styles.name} />
          </View>
          {!group.items.some((i) => i.user_id === m.user_id) && <Text style={styles.small}>Belum pilih menu</Text>}
          {group.items.filter((i) => i.user_id === m.user_id).map((i) => {
            const detail = describeRacikan({ options: i.options, note: i.note ?? '' }, menuOptions);
            return (
              <Animated.View key={i.id} style={styles.item} entering={fadeIn} exiting={fadeOut} layout={layoutShift}>
                <View style={{ flex: 1 }}>
                  <Text raw style={styles.text}>{i.quantity}x {i.name}</Text>
                  {detail !== '' && <Text style={styles.small}>{detail}</Text>}
                  {!group.order && !i.available && <Text style={styles.gone}>Baru saja habis. Hapus dulu, ya.</Text>}
                </View>
                <Text style={styles.text}>{formatRupiah(i.unit_price * i.quantity)}</Text>
                {canRemove(i) && (
                  <Pressable onPress={() => onRemove(i)} disabled={busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={t(`Hapus ${i.name} milik ${m.name}`)} style={({ pressed }) => [styles.remove, (pressed || busy) && { opacity: 0.5 }]}>
                    <Ionicons name="trash-outline" size={18} color={Fixed.ink} />
                  </Pressable>
                )}
              </Animated.View>
            );
          })}
        </Animated.View>
      ))}
      <Dash />
      <View style={styles.row}>
        <Text style={styles.total}>Total</Text>
        <RollingNumber value={total} format={formatRupiah} style={styles.total} />
      </View>
      {adjusted && <Text style={styles.small}>Potongan dan tip sudah dibagi sesuai belanja masing-masing.</Text>}
    </Paper>
  );
}

// Garis putus = tepi atas kotak yang sisanya dipotong: Android tidak menggambar garis putus di satu sisi saja.
const Dash = () => <View style={styles.dash}><View style={styles.dashBox} /></View>;

const styles = StyleSheet.create({
  dash: { height: 2, marginVertical: 12, overflow: 'hidden' },
  dashBox: { height: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1, fontSize: 17, lineHeight: 23, fontWeight: '900', color: Fixed.ink },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 6 },
  text: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: Fixed.ink },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: Fixed.inkSoft },
  gone: { fontSize: 13, lineHeight: 18, fontWeight: '900', color: Fixed.danger },
  remove: { width: 38, height: 38, marginTop: -7, borderRadius: 9, borderWidth: 2, borderColor: Fixed.ink, alignItems: 'center', justifyContent: 'center' },
  total: { fontSize: 20, lineHeight: 26, fontWeight: '900', color: Fixed.ink },
});
