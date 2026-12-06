import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import SunsetScene from '@/components/sunset-scene';
import SunsetBackground from '@/components/sunset-background';
import { colorAt, Img, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah, Product } from '@/data/products';
import { useBreakpoint } from '@/hooks/use-breakpoint';

const CATEGORIES = ['Semua', 'Kopi', 'Non-kopi', 'Dingin', 'Panas'];

const isNonCoffee = (p: Product) => /matcha|chocolate|cokelat|teh|tea/i.test(p.name);
const isIced = (p: Product) => /es |iced|dingin|cold/i.test(p.name);

// Sapaan sesuai jam
const getGreeting = (): [string, string] => {
  const hour = new Date().getHours();
  if (hour < 11) return ['Selamat pagi', 'Ngopi dulu biar melek'];
  if (hour < 15) return ['Selamat siang', 'Siang-siang enaknya yang dingin'];
  if (hour < 18) return ['Selamat sore', 'Ngopi sambil nunggu senja'];
  return ['Selamat malam', 'Secangkir lagi sebelum tidur?'];
};

export default function HomeScreen() {
  const { products, loading } = useProducts();
  const { addToCart } = useCart();
  const [greeting, setGreeting] = useState<[string, string]>(['Halo', '']);
  const [search, setSearch] = useState<string>('');
  const [category, setCategory] = useState<string>('Semua');
  const { bp, columnWidth } = useBreakpoint();
  // Grid "Semua menu": 2 kolom mobile, 3 tablet, 4 desktop
  // dikurangi Senja.shadow karena Brutal menambah margin kanan selebar bayangan
  const gridWidth = columnWidth(bp === 'desktop' ? 4 : bp === 'tablet' ? 3 : 2, 16, 14) - Senja.shadow;

  useEffect(() => {
    setGreeting(getGreeting());
  }, []);

  const filtered = products.filter((p) => {
    if (!p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (category === 'Kopi') return !isNonCoffee(p);
    if (category === 'Non-kopi') return isNonCoffee(p);
    if (category === 'Dingin') return isIced(p);
    if (category === 'Panas') return !isIced(p);
    return true;
  });

  const openDetail = (p: Product) =>
    router.push({ pathname: '/product/[id]', params: { id: String(p.id) } });

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 110 }}>
          {/* Kotak sapaan dengan pemandangan senja */}
          <Brutal bg={Senja.purple} style={styles.hero}>
            <SunsetScene height={150}>
              <Text style={styles.greeting}>{greeting[0]}</Text>
              <Text style={styles.subGreeting}>{greeting[1]}</Text>
            </SunsetScene>
            <View style={styles.searchWrap}>
              <Brutal bg={Senja.cream} radius={10} offset={3} innerStyle={styles.search}>
                <Image source={Img.search} style={styles.searchIcon} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Cari apa aja..."
                  placeholderTextColor={Senja.inkSoft}
                  style={styles.searchInput}
                />
                <Image source={Img.qrcode} style={styles.searchIcon} />
              </Brutal>
            </View>
          </Brutal>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {CATEGORIES.map((c) => (
              <Brutal
                key={c}
                bg={category === c ? Senja.orange : Senja.cream}
                radius={999}
                offset={3}
                style={{ marginRight: 10 }}
                innerStyle={styles.chip}
                onPress={() => setCategory(c)}>
                <Text style={styles.chipText}>{c}</Text>
              </Brutal>
            ))}
          </ScrollView>

          <View style={styles.rowTitle}>
            <Text style={styles.title}>Populer</Text>
            <Pressable onPress={() => router.navigate('/menu')}>
              <Text style={styles.seeAll}>Lihat semua</Text>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={Senja.ink} style={{ height: 190 }} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {filtered.map((p, i) => (
                <Brutal
                  key={p.id}
                  bg={colorAt(i)}
                  style={styles.popular}
                  innerStyle={{ padding: 10 }}
                  onPress={() => openDetail(p)}>
                  <ProductImage product={p} style={styles.popularImage} />
                  <Text style={styles.popularTitle} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.popularExtra} numberOfLines={1}>{p.description}</Text>
                  <Text style={styles.popularPrice}>{formatRupiah(p.price)}</Text>
                </Brutal>
              ))}
              {filtered.length === 0 && <Text style={styles.empty}>Nggak ketemu</Text>}
            </ScrollView>
          )}

          <View style={styles.rowTitle}>
            <Text style={styles.title}>Promo hari ini</Text>
            <Pressable onPress={() => router.navigate('/menu')}>
              <Text style={styles.seeAll}>Lihat semua</Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
            {products.map((p, i) => (
              <Brutal
                key={p.id}
                bg={colorAt(i + 2)}
                style={styles.offer}
                innerStyle={{ padding: 8 }}
                onPress={() => openDetail(p)}>
                <ProductImage product={p} style={styles.offerImage} />
                <View style={styles.offerRow}>
                  <Text style={styles.offerTitle} numberOfLines={1}>{p.name}</Text>
                  <View style={styles.priceTag}>
                    <Text style={styles.priceTagText}>{formatRupiah(p.price)}</Text>
                  </View>
                </View>
              </Brutal>
            ))}
          </ScrollView>

          {/* Semua menu dalam 2 kolom */}
          <View style={styles.rowTitle}>
            <Text style={styles.title}>Semua menu</Text>
          </View>
          <View style={styles.grid}>
            {filtered.map((p, i) => (
              <Brutal
                key={p.id}
                bg={colorAt(i + 1)}
                style={[styles.gridItem, { width: gridWidth }]}
                innerStyle={{ padding: 8 }}
                onPress={() => openDetail(p)}>
                <ProductImage product={p} style={styles.gridImage} />
                <Text style={styles.popularTitle} numberOfLines={1}>{p.name}</Text>
                <View style={styles.gridBottom}>
                  <Text style={styles.gridPrice}>{formatRupiah(p.price)}</Text>
                  <Brutal bg={Senja.orange} radius={8} offset={2} innerStyle={styles.gridPlus} onPress={() => addToCart(p)}>
                    <Text style={styles.gridPlusText}>+</Text>
                  </Brutal>
                </View>
              </Brutal>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const imgBorder = { borderWidth: 2, borderColor: Senja.ink, borderRadius: 8 };

const styles = StyleSheet.create({
  hero: { marginHorizontal: 16, marginTop: 16 },
  searchWrap: { padding: 12, borderTopWidth: 3, borderColor: Senja.ink },
  greeting: { fontSize: 26, fontWeight: '900', color: Senja.yellow },
  subGreeting: { marginTop: 4, fontSize: 15, fontWeight: '600', color: Senja.cream },

  search: { flexDirection: 'row', alignItems: 'center', height: 46, paddingHorizontal: 10 },
  searchIcon: { width: 20, height: 20, tintColor: Senja.ink },
  searchInput: { flex: 1, minWidth: 0, marginHorizontal: 8, fontSize: 15, fontWeight: '600', color: Senja.ink },

  chips: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 },
  chip: { paddingHorizontal: 16, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '800', color: Senja.ink },

  rowTitle: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 20, marginBottom: 8 },
  title: { flex: 1, fontSize: 22, fontWeight: '900', color: Senja.ink },
  seeAll: { fontSize: 14, fontWeight: '800', color: Senja.ink, textDecorationLine: 'underline' },

  hList: { paddingHorizontal: 16, paddingBottom: 4 },
  empty: { fontSize: 16, fontWeight: '700', color: Senja.ink },

  popular: { width: 160, marginRight: 14 },
  popularImage: { width: '100%', height: 90, ...imgBorder },
  popularTitle: { marginTop: 8, fontSize: 16, fontWeight: '900', color: Senja.ink },
  popularExtra: { fontSize: 13, color: Senja.inkSoft },
  popularPrice: { marginTop: 4, fontSize: 16, fontWeight: '900', color: Senja.ink },

  offer: { width: 220, marginRight: 14 },
  offerImage: { width: '100%', height: 110, ...imgBorder },
  offerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  offerTitle: { flex: 1, fontSize: 15, fontWeight: '900', color: Senja.ink },
  priceTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Senja.ink,
    backgroundColor: Senja.cream,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, paddingHorizontal: 16 },
  gridItem: { marginBottom: 16 },
  gridImage: { width: '100%', height: 110, borderWidth: 2, borderColor: Senja.ink, borderRadius: 8 },
  gridBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  gridPrice: { fontSize: 14, fontWeight: '900', color: Senja.ink },
  gridPlus: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  gridPlusText: { fontSize: 18, fontWeight: '900', color: Senja.ink },

  priceTagText: { fontSize: 13, fontWeight: '900', color: Senja.ink },
});
