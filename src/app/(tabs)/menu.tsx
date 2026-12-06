import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import SunsetBackground from '@/components/sunset-background';
import { colorAt, Img, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah, Product } from '@/data/products';
import { useBreakpoint } from '@/hooks/use-breakpoint';

export default function MenuScreen() {
  const { addToCart } = useCart();
  const { products, loading, error, reload } = useProducts();
  const [lastAdded, setLastAdded] = useState<string>('');
  const { bp, columnWidth } = useBreakpoint();
  // Daftar menu: 1 kolom mobile, 2 tablet, 3 desktop (dikurangi margin bayangan Brutal)
  const cols = bp === 'desktop' ? 3 : bp === 'tablet' ? 2 : 1;
  const itemWidth = columnWidth(cols, 16, 14) - Senja.shadow;

  // Notifikasi hilang otomatis setelah 1,5 detik
  useEffect(() => {
    if (lastAdded === '') return;
    const timer = setTimeout(() => setLastAdded(''), 1500);
    return () => clearTimeout(timer);
  }, [lastAdded]);

  const handleAdd = (product: Product) => {
    addToCart(product);
    setLastAdded(product.name);
  };

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Brutal bg={Senja.yellow} radius={10} offset={3} innerStyle={styles.back} onPress={() => router.navigate('/')}>
              <Image source={Img.back2} style={styles.backIcon} />
            </Brutal>
            <Text style={styles.headerTitle}>Menu</Text>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={Senja.ink} style={{ marginTop: 40 }} />
          ) : (
            <>
              {error && (
                <Brutal bg={Senja.pink} style={{ marginBottom: 14 }} innerStyle={{ padding: 12 }} onPress={reload}>
                  <Text style={styles.errorText}>Server lagi nggak bisa dihubungi. Ketuk buat coba lagi.</Text>
                </Brutal>
              )}

              <View style={styles.list}>
              {products.map((item, i) => (
                <Brutal
                  key={item.id}
                  bg={colorAt(i)}
                  style={{ marginBottom: 14, width: itemWidth }}
                  innerStyle={styles.item}
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(item.id) } })}>
                  <ProductImage product={item} style={styles.image} />
                  <View style={styles.info}>
                    <Text style={styles.title}>{item.name}</Text>
                    <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
                    <Text style={styles.price}>{formatRupiah(item.price)}</Text>
                  </View>
                  <Brutal
                    bg={Senja.orange}
                    radius={8}
                    offset={3}
                    style={{ alignSelf: 'flex-end' }}
                    innerStyle={styles.plus}
                    onPress={() => handleAdd(item)}>
                    <Text style={styles.plusText}>+</Text>
                  </Brutal>
                </Brutal>
              ))}
              </View>
            </>
          )}
        </ScrollView>

        {lastAdded !== '' && (
          <View style={styles.toast}>
            <Text style={styles.toastText}>{lastAdded} masuk keranjang</Text>
          </View>
        )}
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 110 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  backIcon: { width: 34, height: 34 },
  headerTitle: { fontSize: 30, fontWeight: '900', color: Senja.ink },

  errorText: { fontSize: 14, fontWeight: '700', color: Senja.ink },

  list: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 },
  item: { flexDirection: 'row', padding: 10 },
  image: { width: 90, height: 90, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  info: { flex: 1, marginHorizontal: 12, justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  desc: { fontSize: 13, color: Senja.inkSoft },
  price: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  plus: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontSize: 20, fontWeight: '900', color: Senja.ink },

  toast: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.yellow,
  },
  toastText: { color: Senja.ink, fontWeight: '900', fontSize: 13 },
});
