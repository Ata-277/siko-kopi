import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import RollingNumber from '@/components/rolling-number';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import type { Bill } from '@/lib/checkout';

const Line = ({ label, value }: { label: string; value: string }) => {
  const styles = useStyles(makeStyles);
  return (
  <View style={styles.line}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>
);
};

export default function BillCard({ bill }: { bill: Bill }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  return (
    <Brutal bg={Senja.cream} style={{ marginTop: 16 }} innerStyle={styles.bill}>
      <View style={styles.line}>
        <Text style={styles.label}>Subtotal</Text>
        <RollingNumber value={bill.subtotal} format={formatRupiah} style={styles.value} />
      </View>
      <Line label="Ongkir" value="Gratis" />
      <Line label="Pajak" value="Udah termasuk" />
      {bill.dealOff > 0 && <Line label={bill.dealLabel} value={`-${formatRupiah(bill.dealOff)}`} />}
      {bill.tumblerOff > 0 && <Line label="Bawa tumbler" value={`-${formatRupiah(bill.tumblerOff)}`} />}
      {bill.tip > 0 && <Line label="Tip barista" value={formatRupiah(bill.tip)} />}
      <View style={styles.divider} />
      <View style={styles.line}>
        <Text style={styles.total}>Total</Text>
        <RollingNumber value={bill.total} format={formatRupiah} style={styles.total} />
      </View>
    </Brutal>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  bill: { padding: 16, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  label: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Senja.inkSoft },
  value: { fontSize: 15, fontWeight: '800', color: Senja.ink },
  divider: { height: 3, backgroundColor: Senja.ink, marginVertical: 4 },
  total: { fontSize: 19, fontWeight: '900', color: Senja.title },
});
