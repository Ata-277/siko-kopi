import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import AddButton, { COUNT_WIDTH } from '@/components/add-button';
import Brutal from '@/components/brutal';
import { useKindColor } from '@/components/menu-tabs';
import OldPrice from '@/components/old-price';
import ProductImage from '@/components/product-image';
import { ProductBadges, RatingText } from '@/components/product-rail';
import Rise from '@/components/rise';
import { Text } from '@/components/text';
import { fadeIn, fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useStyles } from '@/context/theme';
import { formatRupiah, Product } from '@/data/products';
import { routes } from '@/lib/routes';

const DOTS = '.'.repeat(60);

interface ProductListProps {
  products: Product[];
  onAdd: (p: Product) => void;
  // Halaman Favorit: tiap baris punya tombol hati untuk melepasnya.
  onUnlike?: (p: Product) => void;
  // Baris muncul bergiliran, dihitung dari giliran ini.
  stageFrom?: number;
}

// Baris menu seperti di buku menu: nama, titik-titik, harga. Wadah kertasnya dari halaman pemakai.
export default function ProductList({ products, onAdd, onUnlike, stageFrom }: ProductListProps) {
  const styles = useStyles(makeStyles);
  const { items } = useCart();
  return products.map((p, i) => {
    const inCart = items.reduce((n, item) => (item.product.id === p.id ? n + item.quantity : n), 0);
    const row = <Row product={p} inCart={inCart} onAdd={() => onAdd(p)} onUnlike={onUnlike && (() => onUnlike(p))} />;
    return (
      <Animated.View key={p.id} entering={stageFrom === undefined ? fadeIn : undefined} exiting={onUnlike && fadeOut} layout={layoutShift} style={[styles.row, i > 0 && styles.divider]}>
        {stageFrom === undefined ? row : <Rise index={stageFrom + i}>{row}</Rise>}
      </Animated.View>
    );
  });
}

function Row({ product: p, inCart, onAdd, onUnlike }: { product: Product; inCart: number; onAdd: () => void; onUnlike?: () => void }) {
  const styles = useStyles(makeStyles);
  const kind = useKindColor()(p.category ?? 'semua');
  const soldOut = p.available === false;
  // Fotonya ditekan masuk, barisnya tetap diam supaya mudah dibaca.
  const press = useSharedValue(0);
  const photo = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.1 }, { rotate: `${press.value * -3}deg` }] }));
  return (
    // Area detail dan tombol + bersebelahan: tombol tidak boleh bersarang di dalam tombol.
    <View>
      <Pressable
        style={[styles.detail, !!p.originalPrice && styles.promo, soldOut && { opacity: 0.55 }]}
        onPress={() => router.push(routes.product(p.id))}
        onPressIn={() => { press.value = withSpring(1, Motion.springPress); }}
        onPressOut={() => { press.value = withSpring(0, Motion.springSoft); }}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}, ${formatRupiah(p.price)}${soldOut ? ', habis' : ''}`}>
        <Animated.View style={photo}>
          <ProductImage product={p} style={[styles.image, { borderColor: kind }]} />
          <View style={styles.badge}><ProductBadges product={p} /></View>
        </Animated.View>
        <View style={styles.info}>
          <View style={styles.line}>
            <Text style={styles.name}>{p.name}</Text>
            <Text raw style={[styles.dots, { color: kind }]} numberOfLines={1} ellipsizeMode="clip">{DOTS}</Text>
            <Text style={styles.price}>{formatRupiah(p.price)}</Text>
          </View>
          <View style={{ marginTop: 1, paddingRight: 68 + (onUnlike ? 54 : 0) + (inCart ? COUNT_WIDTH : 0) }}>
            <Text style={styles.desc} numberOfLines={2}>{p.description}</Text>
            {p.tasting && <Text style={styles.taste} numberOfLines={1}>{p.tasting}</Text>}
            <RatingText product={p} />
          </View>
        </View>
      </Pressable>
      <View style={styles.side} pointerEvents="box-none">
        <OldPrice product={p} />
        <View style={styles.buttons} pointerEvents="box-none">
          {onUnlike && (
            <Brutal bg={Fixed.pink} radius={10} offset={3} innerStyle={styles.heart} label={`Hapus ${p.name} dari favorit`} onPress={onUnlike}>
              <Ionicons name="heart" size={20} color={Fixed.ink} />
            </Brutal>
          )}
          {!soldOut && <AddButton name={p.name} inCart={inCart} onPress={onAdd} />}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  row: { paddingVertical: 14 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  detail: { flexDirection: 'row', gap: 12, minHeight: 78 },
  // Harga lama butuh satu baris di antara harga dan tombol.
  promo: { minHeight: 98 },
  image: { width: 78, height: 78, borderRadius: 10, borderWidth: 2 },
  badge: { position: 'absolute', top: -21, left: -21 },
  info: { flex: 1 },
  // Nama boleh dua baris; harganya tetap di baris pertama.
  line: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { flexShrink: 1, fontSize: 17, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  dots: { flex: 1, minWidth: 0, marginHorizontal: 4, fontSize: 14, lineHeight: 21, letterSpacing: 2 },
  price: { fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.title },
  buttons: { flexDirection: 'row', gap: 8 },
  heart: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  desc: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: Senja.ink },
  taste: { marginTop: 1, fontSize: 12, lineHeight: 17, fontWeight: '800', color: Senja.inkSoft },
  side: { position: 'absolute', right: 0, top: 22, bottom: -2, alignItems: 'flex-end', justifyContent: 'flex-end', gap: 8 },
});
