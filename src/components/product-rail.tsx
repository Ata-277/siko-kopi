import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import AddButton from '@/components/add-button';
import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import OldPrice from '@/components/old-price';
import ProductImage from '@/components/product-image';
import { WideCard } from '@/components/usual-order';
import { staggerIn } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useT } from '@/context/language';
import { useProducts } from '@/context/products-context';
import { formatRupiah, Product } from '@/data/products';
import { discountPercent } from '@/lib/promo';
import { routes } from '@/lib/routes';

export function ProductBadges({ product }: { product: Product }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const text = product.available === false ? 'Habis' : product.originalPrice ? `-${discountPercent(product)}%` : (product.stockLeft ?? 99) <= 5 ? `Sisa ${product.stockLeft}` : product.isNew ? 'Baru' : null;
  return text ? <Text style={[styles.badge, text === 'Habis' && { backgroundColor: Senja.cream, color: Senja.ink }]}>{text}</Text> : null;
}

export function RatingText({ product }: { product: Product }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const rating = useProducts().ratings.get(product.id);
  const t = useT();
  if (!rating) return null;
  return (
    <View style={styles.rating} accessible accessibilityLabel={t(`Rating ${rating.average} dari ${rating.total} ulasan`)}>
      <Ionicons name="star" size={12} color={Senja.ink} />
      <Text style={styles.ratingText}>{rating.average.toFixed(1)} ({rating.total})</Text>
    </View>
  );
}

// Daftar menu mendatar di Beranda. ranked = urutannya berarti (terlaris), jadi nomornya ditulis.
// Kalau isinya cuma satu, kartunya selebar layar.
export default function ProductRail({ title, products, ranked, onAdd }: { title: string; products: Product[]; ranked?: boolean; onAdd: (p: Product) => void }) {
  const styles = useStyles(makeStyles);
  if (products.length === 0) return null;
  const only = products.length === 1 && products[0].available !== false ? products[0] : null;
  return (
    <View>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {only ? (
        <WideCard product={only} onAdd={() => onAdd(only)} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={CARD + GAP} decelerationRate="fast" contentContainerStyle={styles.list}>
          {products.map((p, i) => {
            const soldOut = p.available === false;
            return (
              <Animated.View key={p.id} entering={staggerIn(i)}>
                <Brutal style={styles.card} innerStyle={{ flexGrow: 1 }}>
                  {/* Area detail dan tombol + bersebelahan: tombol tidak boleh bersarang di dalam tombol. */}
                  <Pressable
                    style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.7 }]}
                    onPress={() => router.push(routes.product(p.id))}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}, ${formatRupiah(p.price)}${soldOut ? ', habis' : ''}`}>
                    <View style={[styles.photo, soldOut && { opacity: 0.45 }]}><ProductImage product={p} style={styles.image} /></View>
                    <View style={styles.body}>
                      <Text style={styles.name} numberOfLines={2}>{p.name}</Text>
                      <RatingText product={p} />
                      <View style={styles.prices}>
                        <OldPrice product={p} />
                        <Text style={styles.price}>{formatRupiah(p.price)}</Text>
                      </View>
                    </View>
                  </Pressable>
                  {ranked && <Text raw style={styles.rank}>{i + 1}</Text>}
                  <View style={styles.badgeSpot}><ProductBadges product={p} /></View>
                  {!soldOut && <AddButton name={p.name} style={styles.add} onPress={() => onAdd(p)} />}
                </Brutal>
              </Animated.View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const CARD = 156;
const GAP = 14;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginHorizontal: 16, marginTop: 28, marginBottom: 10, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  list: { paddingHorizontal: 16, paddingBottom: 6 },
  card: { width: CARD, marginRight: GAP, flexGrow: 1 },
  photo: { height: 116, borderBottomWidth: 3, borderColor: Senja.ink },
  image: { width: '100%', height: '100%' },
  body: { flex: 1, minHeight: 90, padding: 10 },
  name: { fontSize: 15, lineHeight: 19, fontWeight: '900', color: Senja.ink },
  prices: { flex: 1, justifyContent: 'flex-end', minHeight: 44, paddingRight: 52 },
  price: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  add: { position: 'absolute', right: 5, bottom: 5 },
  rank: {
    position: 'absolute', top: 0, left: 0, minWidth: 34, height: 38, paddingHorizontal: 8, borderBottomRightRadius: 10, borderRightWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink,
    backgroundColor: Fixed.yellow, fontSize: 24, lineHeight: 34, fontWeight: '900', textAlign: 'center', color: Fixed.ink,
  },
  badgeSpot: { position: 'absolute', top: 70, left: -6 },
  badge: {
    position: 'absolute', top: 16, left: 16, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 2, borderColor: Senja.ink,
    overflow: 'hidden', backgroundColor: Fixed.yellow, fontSize: 12, fontWeight: '900', color: Fixed.ink,
  },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ratingText: { fontSize: 12, fontWeight: '800', color: Senja.ink },
});
