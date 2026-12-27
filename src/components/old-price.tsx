import React from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/text';
import { Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { formatRupiah, Product } from '@/data/products';

// Harga normal yang dicoret; tidak tampil kalau menu tidak sedang promo.
export default function OldPrice({ product }: { product: Product }) {
  const styles = useStyles(makeStyles);
  if (!product.originalPrice) return null;
  return (
    <Text style={styles.old} accessibilityLabel={`Harga normal ${formatRupiah(product.originalPrice)}`}>
      {formatRupiah(product.originalPrice)}
    </Text>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  old: { fontSize: 12, fontWeight: '700', color: Senja.inkSoft, textDecorationLine: 'line-through' },
});
