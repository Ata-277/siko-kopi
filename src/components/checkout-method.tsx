import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import TablePicker from '@/components/table-picker';
import { Btn, Chip, Chips, Field, Muted, Notice, Toggle } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { usePreferences } from '@/context/preferences-context';
import { formatRupiah } from '@/data/products';
import { describeStatus } from '@/lib/cafe-status';
import { clockWib, dayLabel, slotsForDay } from '@/lib/cafe-time';
import { Fulfillment, FULFILLMENT_LABEL } from '@/lib/order-workflow';
import { routes } from '@/lib/routes';
import { TUMBLER_DISCOUNT } from '@/lib/rewards';
import { useTableStatus } from '@/hooks/use-table-status';
import { takeTable } from '@/lib/tables-api';

export interface MethodState {
  fulfillment: Fulfillment;
  address: string;
  tableNo: string;
  pickupAt: number | null;
  tumbler: boolean;
  noStraw: boolean;
  tip: number;
}

export const emptyMethod: MethodState = { fulfillment: 'takeaway', address: '', tableNo: '', pickupAt: null, tumbler: false, noStraw: false, tip: 0 };

const TIPS = [0, 2000, 5000, 10000];

const ICON = { dine_in: 'restaurant-outline', takeaway: 'bag-handle-outline', delivery: 'bicycle-outline' } as const;

export default function CheckoutMethod({ value, onChange }: { value: MethodState; onChange: (next: MethodState) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { info, status, branch } = useCafe();
  const { addresses } = usePreferences();
  const [day, setDay] = useState(0);
  const now = Date.now();
  const set = (patch: Partial<MethodState>) => onChange({ ...value, ...patch });

  const open = !status || status.is_open;
  const scheduling = value.fulfillment === 'takeaway' && value.pickupAt !== null;
  const slots = info ? slotsForDay(info.hours, day, now, 30, 15) : [];
  // Cari hari buka terdekat supaya "Jadwalkan" langsung menampilkan jam.
  const startSchedule = () => {
    for (let d = 0; info && d < 7; d++) {
      const first = slotsForDay(info.hours, d, now, 30, 15)[0];
      if (first) {
        setDay(d);
        set({ pickupAt: first });
        return;
      }
    }
  };

  return (
    <View>
      {status && !open && <Notice text={`${describeStatus(status, now).title}. ${describeStatus(status, now).detail}`} />}

      <Text style={styles.title}>Cara ambil</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {(Object.keys(FULFILLMENT_LABEL) as Fulfillment[]).map((m) => (
          <Brutal
            key={m}
            bg={value.fulfillment === m ? Fixed.yellow : Senja.cream}
            radius={10}
            offset={3}
            style={{ flex: 1 }}
            innerStyle={styles.method}
            label={`${FULFILLMENT_LABEL[m]}${value.fulfillment === m ? ', dipilih' : ''}`}
            onPress={() => set({ fulfillment: m, pickupAt: m === 'takeaway' ? value.pickupAt : null })}>
            <Bump on={value.fulfillment === m}><Ionicons name={ICON[m]} size={20} color={value.fulfillment === m ? Fixed.ink : Senja.ink} /></Bump>
            <Text style={[styles.methodText, value.fulfillment === m && { color: Fixed.ink }]}>{FULFILLMENT_LABEL[m]}</Text>
          </Brutal>
        ))}
      </View>
      <View style={styles.branch}>
        <Ionicons name="storefront-outline" size={16} color={Senja.ink} />
        <Text style={styles.branchText}>{branch?.name ?? 'Memuat kafe...'} · bayar {value.fulfillment === 'delivery' ? 'ke kurir' : 'di kasir'}</Text>
      </View>

      {value.fulfillment === 'dine_in' && (
        <View style={styles.block}>
          <DineInTable value={value.tableNo} onChange={(tableNo) => set({ tableNo })} />
        </View>
      )}

      {value.fulfillment === 'takeaway' && info && (
        <View style={styles.block}>
          <Chips>
            <Chip title="Sekarang" icon="flash-outline" selected={!scheduling} onPress={() => set({ pickupAt: null })} />
            <Chip title="Jadwalkan" icon="time-outline" selected={scheduling} onPress={startSchedule} />
          </Chips>
          {scheduling && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.scroll}>
                {Array.from({ length: 7 }, (_, d) => d)
                  .filter((d) => slotsForDay(info.hours, d, now, 30, 15).length > 0)
                  .map((d) => (
                    <Chip
                      key={d}
                      title={dayLabel(now + d * 86_400_000, now)}
                      selected={day === d}
                      onPress={() => {
                        setDay(d);
                        set({ pickupAt: slotsForDay(info.hours, d, now, 30, 15)[0] });
                      }}
                    />
                  ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.scroll}>
                {slots.map((t) => (
                  <Chip key={t} title={clockWib(t)} label={`Ambil jam ${clockWib(t)}`} selected={value.pickupAt === t} onPress={() => set({ pickupAt: t })} />
                ))}
              </ScrollView>
            </>
          )}
        </View>
      )}

      {value.fulfillment === 'delivery' && (
        <View style={styles.block}>
          {status?.delivery_paused && <Notice text="Antar lagi dijeda dulu. Pilih ambil sendiri atau makan di tempat, ya." />}
          {addresses.length > 0 && (
            <>
              <Muted style={{ marginBottom: 8 }}>Alamat terakhir</Muted>
              <Chips>
                {addresses.map((a) => (
                  <Chip key={a} title={a.length > 32 ? `${a.slice(0, 32)}…` : a} label={a} selected={value.address === a} onPress={() => set({ address: a })} />
                ))}
              </Chips>
            </>
          )}
          <Field
            label="Alamat antar"
            value={value.address}
            onChangeText={(address) => set({ address })}
            placeholder="Jalan, nomor, patokan"
            multiline
            maxLength={200}
            autoComplete="street-address"
            textContentType="fullStreetAddress"
          />
        </View>
      )}

      <Text style={styles.title}>Kemasan</Text>
      {value.fulfillment !== 'delivery' && (
        <Toggle icon="leaf-outline" title="Bawa tumbler sendiri" hint={`Hemat ${formatRupiah(TUMBLER_DISCOUNT)}. Tunjukkan tumblermu ke barista.`} value={value.tumbler} onChange={(tumbler) => set({ tumbler })} />
      )}
      <Toggle icon="water-outline" title="Tanpa sedotan" value={value.noStraw} onChange={(noStraw) => set({ noStraw })} />

      <Text style={styles.title}>Tip barista (opsional)</Text>
      <Chips>
        {TIPS.map((t) => (
          <Chip key={t} title={t ? formatRupiah(t) : 'Tanpa tip'} selected={value.tip === t} onPress={() => set({ tip: t })} />
        ))}
      </Chips>
    </View>
  );
}

// Menekan satu meja langsung menahannya, jadi tidak direbut orang lain selagi membayar.
function DineInTable({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const { branch } = useCafe();
  const userId = useAuth().user?.id;
  const { tables, reload } = useTableStatus();
  const styles = useStyles(makeStyles);
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const pick = async (code: string) => {
    if (asking) return;
    setError('');
    if (!code) return onChange('');
    setAsking(code);
    const got = await takeTable(branch?.id, !!userId, code);
    setAsking(null);
    if ('error' in got) setError(got.error);
    else onChange(got.code);
    reload();
  };
  return (
    <View>
      <Text style={styles.pickTitle}>Meja mana?</Text>
      <TablePicker tables={tables} value={asking ?? value} onPick={pick} optional onMap={() => router.push(routes.cafeMapBack)} />
      <Notice text={error} />
      <Btn title="Scan QR meja" icon="qr-code-outline" bg={Fixed.yellow} style={{ marginTop: 12, marginRight: 4 }} onPress={() => router.push(routes.scanTableBack)} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginTop: 16, marginBottom: 10, fontSize: 18, fontWeight: '900', color: Senja.title },
  row: { flexDirection: 'row', gap: 10 },
  method: { minHeight: 64, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 4 },
  methodText: { fontSize: 12, fontWeight: '900', textAlign: 'center', color: Senja.ink },
  branch: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  branchText: { flex: 1, fontSize: 13, fontWeight: '800', color: Senja.ink },
  block: { marginTop: 12 },
  pickTitle: { marginBottom: 8, fontSize: 15, fontWeight: '900', color: Senja.ink },
  bleed: { marginHorizontal: -16, marginTop: 10, flexGrow: 0 },
  scroll: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
});
