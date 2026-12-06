import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import SunsetBackground from '@/components/sunset-background';
import { colorAt, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah } from '@/data/products';

// Daftar menu yang di-love dari halaman detail
export default function FavoriteScreen() {
  const { favorites, toggleFavorite, addToCart } = useCart();
  const { products } = useProducts();

  const list = products.filter((p) => favorites.includes(p.id));

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Text style={styles.headerTitle}>Favorit</Text>

          {list.length === 0 ? (
            <Brutal bg={Senja.lilac} innerStyle={styles.empty}>
              <Ionicons name="heart-outline" size={56} color={Senja.ink} />
              <Text style={styles.emptyTitle}>Belum ada favorit</Text>
              <Text style={styles.emptyText}>Tekan tombol hati di halaman menu buat nyimpen kopi kesukaanmu.</Text>
              <Brutal bg={Senja.orange} style={{ alignSelf: 'stretch', marginTop: 8 }} innerStyle={styles.button} onPress={() => router.navigate('/menu')}>
                <Text style={styles.buttonText}>Lihat menu</Text>
              </Brutal>
            </Brutal>
          ) : (
            list.map((item, i) => (
              <Brutal
                key={item.id}
                bg={colorAt(i)}
                style={{ marginBottom: 14 }}
                innerStyle={styles.item}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(item.id) } })}>
                <ProductImage product={item} style={styles.image} />
                <View style={styles.info}>
                  <Text style={styles.title}>{item.name}</Text>
                  <Text style={styles.price}>{formatRupiah(item.price)}</Text>
                </View>
                <View style={styles.actions}>
                  <Brutal bg={Senja.pink} radius={8} offset={2} innerStyle={styles.small} onPress={() => toggleFavorite(item.id)}>
                    <Ionicons name="heart" size={18} color={Senja.ink} />
                  </Brutal>
                  <Brutal bg={Senja.orange} radius={8} offset={2} innerStyle={styles.small} onPress={() => addToCart(item)}>
                    <Text style={styles.plus}>+</Text>
                  </Brutal>
                </View>
              </Brutal>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 110 },
  headerTitle: { fontSize: 30, fontWeight: '900', color: Senja.ink, marginBottom: 20 },

  empty: { alignItems: 'center', gap: 8, padding: 24 },
  emptyTitle: { fontSize: 20, fontWeight: '900', color: Senja.ink },
  emptyText: { fontSize: 14, fontWeight: '600', color: Senja.inkSoft, textAlign: 'center' },
  button: { paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 17 },

  item: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  image: { width: 72, height: 72, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  info: { flex: 1, marginHorizontal: 12 },
  title: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  price: { marginTop: 4, fontSize: 15, fontWeight: '800', color: Senja.ink },
  actions: { gap: 8 },
  small: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  plus: { fontSize: 20, fontWeight: '900', color: Senja.ink },
});
