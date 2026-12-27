import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/components/text';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import { Btn, Muted, Notice } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { cafeError, PromoCode } from '@/lib/cafe-api';
import { dateTimeWib } from '@/lib/cafe-time';
import { bestVoucher, checkPromoCode, discountOf, Drink, isUsable, Voucher } from '@/lib/rewards';

export type Deal = { type: 'voucher'; voucher: Voucher } | { type: 'promo'; promo: PromoCode };

interface Props {
  vouchers: Voucher[];
  subtotal: number;
  drinks: Drink[];
  value: Deal | null;
  onChange: (deal: Deal | null) => void;
}

const shortOf = (v: Voucher, subtotal: number) => (subtotal < v.min_total ? `Kurang ${formatRupiah(v.min_total - subtotal)} lagi` : 'Menu gratisnya belum ada di keranjang');

// Satu potongan per pesanan: voucher dari dompet atau kode promo.
export default function VoucherPicker({ vouchers, subtotal, drinks, value, onChange }: Props) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const list = vouchers
    .filter((v) => isUsable(v))
    .map((v) => ({ v, off: discountOf(v, subtotal, drinks) }))
    .sort((a, b) => b.off - a.off);

  const best = bestVoucher(vouchers, subtotal, drinks);

  const apply = async () => {
    if (!code.trim()) return setError('Isi kodenya dulu.');
    setBusy(true);
    setError('');
    try {
      const promo = await checkPromoCode(code);
      onChange({ type: 'promo', promo });
      if (subtotal < promo.min_total) setError(`Kode ini untuk belanja minimal ${formatRupiah(promo.min_total)}.`);
    } catch (e) {
      setError(cafeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Text style={styles.title}>Voucher & promo</Text>
      {list.map(({ v, off }) => {
        const selected = value?.type === 'voucher' && value.voucher.id === v.id;
        return (
          <Brutal
            key={v.id}
            bg={selected ? Fixed.lilac : Senja.cream}
            style={{ marginBottom: 10 }}
            innerStyle={styles.voucher}
            label={`${v.title}, ${off > 0 ? `hemat ${formatRupiah(off)}` : shortOf(v, subtotal)}${selected ? ', dipakai' : ''}`}
            disabled={off <= 0 && !selected}
            onPress={() => onChange(selected ? null : { type: 'voucher', voucher: v })}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, selected && { color: Fixed.ink }]}>{v.title}{v.id === best?.id ? ' · paling hemat' : ''}</Text>
              <Muted style={selected ? { color: Fixed.inkSoft } : undefined}>{off > 0 ? `Hemat ${formatRupiah(off)}` : shortOf(v, subtotal)} · sampai {dateTimeWib(v.expires_at)}</Muted>
            </View>
            <Bump on={selected}><Text style={[styles.pick, selected && { color: Fixed.ink }]}>{selected ? 'Dipakai' : 'Pakai'}</Text></Bump>
          </Brutal>
        );
      })}
      <Brutal bg={Senja.cream} innerStyle={styles.codeRow}>
        <TextInput
          value={code}
          onChangeText={(t) => {
            setCode(t.toUpperCase());
            setError('');
            if (value?.type === 'promo') onChange(null);
          }}
          placeholder="Punya kode promo?"
          placeholderTextColor={Senja.inkSoft}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={15}
          style={styles.input}
          accessibilityLabel="Kode promo"
          onSubmitEditing={apply}
        />
        <Btn title={value?.type === 'promo' ? 'Terpakai' : 'Pakai'} small bg={value?.type === 'promo' ? Senja.lilac : Senja.pink} busy={busy} onPress={apply} />
      </Brutal>
      {value?.type === 'promo' && !error && <Notice ok text={`${value.promo.code}: ${value.promo.description}`} />}
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginTop: 16, marginBottom: 10, fontSize: 18, fontWeight: '900', color: Senja.title },
  voucher: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  name: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  pick: { fontSize: 14, fontWeight: '900', color: Senja.ink },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, paddingLeft: 6, paddingRight: 8 },
  input: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 8, fontSize: 16, fontWeight: '700', color: Senja.ink },
});
