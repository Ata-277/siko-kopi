import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import SunsetBackground from '@/components/sunset-background';
import { Img, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah } from '@/data/products';
import { useBreakpoint } from '@/hooks/use-breakpoint';

// Ukuran gelas: ikon cangkir makin besar seperti viewholder_size
const SIZES = [
  { label: 'S', icon: 30 },
  { label: 'M', icon: 40 },
  { label: 'L', icon: 50 },
];

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { addToCart, favorites, toggleFavorite } = useCart();
  const { products, loading } = useProducts();

  const [qty, setQty] = useState<number>(1);
  const [size, setSize] = useState<string>('M');
  // Layar >= 1024px: gambar di kiri, info + tombol di kanan
  const wide = useBreakpoint().width >= 1024;

  const product = products.find((p) => p.id === Number(id));

  if (loading) {
    return (
      <SunsetBackground>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Senja.ink} />
        </View>
      </SunsetBackground>
    );
  }

  if (!product) {
    return (
      <SunsetBackground>
        <View style={styles.center}>
          <Text style={styles.title}>Menu nggak ada</Text>
          <Brutal bg={Senja.orange} innerStyle={styles.button} onPress={() => router.back()}>
            <Text style={styles.buttonText}>Balik</Text>
          </Brutal>
        </View>
      </SunsetBackground>
    );
  }

  const favorite = favorites.includes(product.id);

  const handleAdd = () => {
    for (let i = 0; i < qty; i++) addToCart(product);
    router.back();
  };

  const addButton = (
    <Brutal
      bg={Senja.orange}
      style={wide ? { marginTop: 28 } : { marginHorizontal: 16, marginBottom: 12 }}
      innerStyle={styles.button}
      onPress={handleAdd}>
      <Text style={styles.buttonText}>Masukin keranjang</Text>
    </Brutal>
  );

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
          <View style={wide && styles.wideRow}>
          <View style={wide && styles.wideCol}>
            <Brutal bg={Senja.purple} radius={20} offset={6}>
              <ProductImage product={product} style={styles.image} />
            </Brutal>

            <Brutal bg={Senja.yellow} radius={10} offset={3} style={[styles.topBtn, { left: 12 }]} innerStyle={styles.topInner} onPress={() => router.back()}>
              <Image source={Img.back2} style={styles.topIcon} />
            </Brutal>
            <Brutal
              bg={favorite ? Senja.pink : Senja.cream}
              radius={10}
              offset={3}
              style={[styles.topBtn, { right: 18 }]}
              innerStyle={styles.topInner}
              onPress={() => toggleFavorite(product.id)}>
              <Ionicons name={favorite ? 'heart' : 'heart-outline'} size={22} color={Senja.ink} />
            </Brutal>

            {/* Pengatur jumlah, nempel di tepi bawah gambar */}
            <Brutal bg={Senja.cream} radius={10} offset={3} style={styles.qty} innerStyle={styles.qtyInner}>
              <Text style={styles.qtySign} onPress={() => setQty(Math.max(1, qty - 1))}>-</Text>
              <Text style={styles.qtyText}>{qty}</Text>
              <Text style={styles.qtySign} onPress={() => setQty(qty + 1)}>+</Text>
            </Brutal>
          </View>

          <View style={[styles.info, wide && styles.wideCol]}>
          <View style={[styles.titleRow, wide && { marginTop: 0 }]}>
            <Text style={styles.title}>{product.name}</Text>
            <View style={styles.priceTag}>
              <Text style={styles.priceText}>{formatRupiah(product.price)}</Text>
            </View>
          </View>

          <View style={styles.rating}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Ionicons key={i} name="star" size={18} color={Senja.ink} />
            ))}
          </View>

          <Text style={styles.desc}>{product.description}</Text>

          <Text style={styles.sizeTitle}>Ukuran gelas</Text>
          <View style={styles.sizeRow}>
            {SIZES.map((s) => (
              <Brutal
                key={s.label}
                bg={size === s.label ? Senja.lilac : Senja.cream}
                style={{ marginRight: 12 }}
                innerStyle={styles.size}
                onPress={() => setSize(s.label)}>
                <Image source={Img.coffee} style={{ width: s.icon, height: s.icon }} />
                <Text style={styles.sizeLabel}>{s.label}</Text>
              </Brutal>
            ))}
          </View>

          {wide && addButton}
          </View>
          </View>
        </ScrollView>

        {!wide && addButton}
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 40, paddingTop: 24 },
  wideCol: { flex: 1 },
  // Sejajarkan tepi kanan info dengan kartu gambar (yang bergeser oleh bayangan 6px)
  info: { paddingRight: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 16 },

  image: { width: '100%', height: 340 },
  topBtn: { position: 'absolute', top: 12 },
  topInner: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  topIcon: { width: 34, height: 34 },

  qty: { position: 'absolute', bottom: -18, left: '50%', marginLeft: -60, width: 120 },
  qtyInner: { flexDirection: 'row', alignItems: 'center', height: 38 },
  qtySign: { width: 44, lineHeight: 38, textAlign: 'center', fontSize: 20, fontWeight: '900', color: Senja.ink },
  qtyText: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '900', color: Senja.ink },

  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 34 },
  title: { flex: 1, fontSize: 26, fontWeight: '900', color: Senja.ink },
  priceTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.yellow,
  },
  priceText: { fontSize: 17, fontWeight: '900', color: Senja.ink },
  rating: { flexDirection: 'row', gap: 2, marginVertical: 8 },
  desc: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: Senja.inkSoft },

  sizeTitle: { marginTop: 16, marginBottom: 10, fontSize: 18, fontWeight: '900', color: Senja.ink },
  sizeRow: { flexDirection: 'row' },
  size: { width: 80, height: 80, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  sizeLabel: { fontSize: 13, fontWeight: '900', color: Senja.ink },

  button: { paddingVertical: 15, paddingHorizontal: 24, alignItems: 'center' },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 18 },
});
