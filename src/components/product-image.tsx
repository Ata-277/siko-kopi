import React, { useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View } from 'react-native';

import { colorAt, Senja } from '@/constants/senja';
import { Product } from '@/data/products';

interface ProductImageProps {
  product: Product;
  style?: StyleProp<ImageStyle>;
}

// Foto produk dari internet. Kalau gagal dimuat (offline atau link mati),
// diganti kotak warna berisi emoji supaya tidak tampil kosong.
export default function ProductImage({ product, style }: ProductImageProps) {
  const [failed, setFailed] = useState<boolean>(false);

  if (failed || !product.image) {
    const flat = StyleSheet.flatten(style) ?? {};
    const size = typeof flat.height === 'number' ? flat.height : 90;
    return (
      <View style={[style as object, styles.fallback, { backgroundColor: colorAt(product.id + 1) }]}>
        <Text style={{ fontSize: size * 0.45 }}>{product.emoji ?? '☕'}</Text>
      </View>
    );
  }

  return <Image source={{ uri: product.image }} style={style} onError={() => setFailed(true)} />;
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', borderColor: Senja.ink },
});
