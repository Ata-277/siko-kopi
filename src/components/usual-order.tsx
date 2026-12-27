import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import AddButton from '@/components/add-button';
import Brutal from '@/components/brutal';
import OldPrice from '@/components/old-price';
import ProductImage from '@/components/product-image';
import { Text } from '@/components/text';
import { Fixed, Palette } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { ThemeScope, usePalette, useStyles } from '@/context/theme';
import { formatRupiah, Product } from '@/data/products';
import { defaultRacikan, describeRacikan, optionsPrice, Racikan, racikanFromOrder } from '@/lib/racikan';
import { routes } from '@/lib/routes';
import { usualItems } from '@/lib/usual';

export interface UsualLine { product: Product; racikan: Racikan; detail: string; price: number }

// Pesanan yang paling sering, lengkap dengan racikan terakhirnya. Yang sedang habis dilewati.
export function useUsual(): UsualLine[] {
  const { orders } = useCart();
  const { products, menuOptions } = useProducts();
  return usualItems(orders).flatMap((item) => {
    const known = products.find((p) => p.id === item.product_id);
    if (!known || known.available === false) return [];
    const { product, racikan } = racikanFromOrder(item, products, menuOptions) ?? { product: known, racikan: defaultRacikan(known, menuOptions) };
    return [{ product, racikan, detail: describeRacikan(racikan, menuOptions), price: product.price + optionsPrice(racikan.options, menuOptions) }];
  });
}

// "Seperti biasa?": satu ketukan untuk pesanan langganan.
export default function UsualOrder({ lines, onAdd }: { lines: UsualLine[]; onAdd: (product: Product, racikan: Racikan) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  if (lines.length === 0) return null;
  const [first, ...others] = lines;
  return (
    <View>
      <Text style={styles.title} accessibilityRole="header">Seperti biasa?</Text>
      <WideCard product={first.product} detail={first.detail} price={first.price} onAdd={() => onAdd(first.product, first.racikan)} />
      {others.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.others}>
          {others.map((o) => (
            <Brutal key={o.product.id} bg={Senja.cream} radius={999} offset={3} innerStyle={styles.other} label={`Tambah ${o.product.name} ke keranjang`} onPress={() => onAdd(o.product, o.racikan)}>
              <ProductImage product={o.product} style={styles.otherImage} />
              <Text style={styles.otherText}>{o.product.name}</Text>
              <Ionicons name="add" size={20} color={Senja.ink} />
            </Brutal>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// Satu menu selebar layar, dengan foto sampai ke tepi kartu.
export function WideCard({ product, detail, price = product.price, onAdd }: { product: Product; detail?: string; price?: number; onAdd: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Brutal bg={Fixed.yellow} style={styles.card} innerStyle={styles.row}>
      {/* Kartunya tetap kuning cerah di mode gelap, jadi isinya selalu memakai warna terang. */}
      <ThemeScope mode="light"><WideBody product={product} detail={detail} price={price} onAdd={onAdd} /></ThemeScope>
    </Brutal>
  );
}

function WideBody({ product, detail, price, onAdd }: { product: Product; detail?: string; price: number; onAdd: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <>
      <Pressable style={({ pressed }) => [styles.photo, pressed && { opacity: 0.7 }]} onPress={() => router.push(routes.product(product.id))} accessibilityRole="button" accessibilityLabel={`Lihat detail ${product.name}`}>
        <ProductImage product={product} style={styles.image} />
      </Pressable>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
        <Text style={styles.detail} numberOfLines={2}>{detail || product.description}</Text>
        <View style={styles.buy}>
          <Text style={styles.price}>{formatRupiah(price)}</Text>
          <OldPrice product={product} />
        </View>
        <AddButton name={product.name} title="Tambah" onPress={onAdd} />
      </View>
    </>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { marginHorizontal: 16, marginTop: 24, marginBottom: 10, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  card: { marginLeft: 16, marginRight: 20 },
  row: { flexDirection: 'row', minHeight: 132 },
  photo: { width: 116, borderRightWidth: 3, borderColor: Senja.ink },
  image: { position: 'absolute', width: '100%', height: '100%' },
  body: { flex: 1, padding: 12 },
  name: { fontSize: 18, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  detail: { marginTop: 2, fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.ink },
  buy: { flexGrow: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6, marginBottom: 8 },
  price: { fontSize: 17, fontWeight: '900', color: Senja.ink },
  others: { gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  other: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 5, paddingRight: 12 },
  otherImage: { width: 30, height: 30, borderRadius: 15 },
  otherText: { fontSize: 14, fontWeight: '800', color: Senja.ink },
});
