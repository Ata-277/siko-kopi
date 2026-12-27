import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Keyframe, ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import OldPrice from '@/components/old-price';
import { Photo } from '@/components/photo-field';
import ProductImage from '@/components/product-image';
import { Btn, Card, Muted, Notice, Section, Stars, Strong } from '@/components/ui';
import RacikanPicker from '@/components/racikan-picker';
import RollingNumber from '@/components/rolling-number';
import { fadeIn, fadeOut, layoutShift, Motion, nativeOnly, staggerIn } from '@/constants/motion';
import SunsetBackground from '@/components/sunset-background';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useCart } from '@/context/cart-context';
import { usePreferences } from '@/context/preferences-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah } from '@/data/products';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useSavedRacikan } from '@/hooks/use-saved-racikan';
import { fetchProductReviews, ProductReview } from '@/lib/cafe-api';
import { allergyMatches, defaultRacikan, optionsFor, optionsPrice, Racikan } from '@/lib/racikan';

// Foto produk "membesar" dari kartu menu: pengganti shared element yang jalan di Expo Go dan web.
const heroIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.94 }, { translateY: 16 }] },
  100: { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }], easing: Motion.easeOut },
})
  .duration(320)
  .reduceMotion(ReduceMotion.System);

const checkIn = ZoomIn.springify().damping(14).stiffness(260).reduceMotion(ReduceMotion.System);

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/menu'));

export default function ProductDetailScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { id, promoCode } = useLocalSearchParams<{ id: string; promoCode?: string }>();
  const { addToCart, favorites, toggleFavorite } = useCart();
  const { products, menuOptions, ratings, loading } = useProducts();
  const { sugar, milk, allergy } = usePreferences();
  const savedRacikan = useSavedRacikan();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  useEffect(() => {
    fetchProductReviews(Number(id)).then(setReviews);
  }, [id]);

  const [qty, setQty] = useState<number>(1);
  // null = belum diubah, pakai racikan standar menu ini.
  const [chosen, setChosen] = useState<Racikan | null>(null);
  const [added, setAdded] = useState<boolean>(false);
  const backTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (backTimer.current) clearTimeout(backTimer.current);
  }, []);
  const wide = useBreakpoint().width >= 1024;

  const product = products.find((p) => p.id === Number(id));

  if (loading && !product) {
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
          <Brutal bg={Senja.orange} innerStyle={styles.button} onPress={() => goBack()}>
            <Text style={styles.buttonText}>Balik</Text>
          </Brutal>
        </View>
      </SunsetBackground>
    );
  }

  const favorite = favorites.includes(product.id);
  const racikan = chosen ?? defaultRacikan(product, menuOptions, { sugar, milk, allergy });
  const soldOut = product.available === false;
  const rating = ratings.get(product.id);
  const risky = allergyMatches(product, allergy);
  const unitPrice = product.price + optionsPrice(racikan.options, menuOptions);

  const handleAdd = () => {
    if (added) return;
    addToCart(product, racikan, qty);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Tombol berubah jadi konfirmasi dulu, baru kembali: pengguna lihat pesanannya masuk.
    setAdded(true);
    backTimer.current = setTimeout(() => goBack(), 650);
  };

  const addButton = (
    <Brutal
      bg={added ? Senja.yellow : Senja.orange}
      style={wide ? { marginTop: 28 } : { marginLeft: 16, marginRight: 20, marginBottom: 12 }}
      innerStyle={styles.button}
      label={added ? 'Sudah masuk keranjang' : `Masukin ${qty} ${product.name} ke keranjang`}
      disabled={soldOut}
      onPress={handleAdd}>
      {/* Morph: isi tombol berganti dengan crossfade, ukurannya menyesuaikan lewat layout transition. */}
      <Animated.View layout={layoutShift} style={styles.buttonRow}>
        {added ? (
          <Animated.View key="done" entering={fadeIn} exiting={fadeOut} style={styles.buttonRow}>
            <Animated.View entering={checkIn}>
              <Ionicons name="checkmark-circle" size={22} color={Senja.ink} />
            </Animated.View>
            <Text style={styles.buttonText}>Masuk keranjang!</Text>
          </Animated.View>
        ) : (
          <Animated.View key="idle" entering={fadeIn} exiting={fadeOut} style={styles.buttonRow}>
            <Text style={styles.buttonText}>{soldOut ? 'Lagi habis' : 'Masukin keranjang · '}</Text>
            {!soldOut && <RollingNumber value={qty * unitPrice} format={formatRupiah} style={styles.buttonText} />}
          </Animated.View>
        )}
      </Animated.View>
    </Brutal>
  );

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
          <View style={wide && styles.wideRow}>
          <View style={wide && styles.wideCol}>
            <Animated.View entering={nativeOnly ? heroIn : undefined}>
              <Brutal bg={Fixed.purple} radius={20} offset={6}>
                <ProductImage product={product} style={styles.image} />
              </Brutal>
            </Animated.View>

            <Brutal bg={Fixed.yellow} radius={10} offset={3} style={[styles.topBtn, { left: 12 }]} innerStyle={styles.topInner} label="Kembali" onPress={() => goBack()}>
              <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
            </Brutal>
            <Brutal
              bg={favorite ? Senja.pink : Senja.cream}
              radius={10}
              offset={3}
              style={[styles.topBtn, { right: 18 }]}
              innerStyle={styles.topInner}
              label={favorite ? `Hapus ${product.name} dari favorit` : `Tambah ${product.name} ke favorit`}
              onPress={() => toggleFavorite(product.id)}>
              <Ionicons name={favorite ? 'heart' : 'heart-outline'} size={22} color={Senja.ink} />
            </Brutal>

            <Brutal bg={Senja.cream} radius={10} offset={3} style={styles.qty} innerStyle={styles.qtyInner}>
              <Text style={styles.qtySign} accessibilityRole="button" accessibilityLabel="Kurangi jumlah" suppressHighlighting onPress={() => setQty(Math.max(1, qty - 1))}>-</Text>
              <View style={styles.qtyValue}>
                <RollingNumber value={qty} style={styles.qtyText} accessibilityLabel={`Jumlah ${qty}`} />
              </View>
              <Text style={styles.qtySign} accessibilityRole="button" accessibilityLabel="Tambah jumlah" suppressHighlighting onPress={() => setQty(qty + 1)}>+</Text>
            </Brutal>
          </View>

          <Animated.View entering={staggerIn(2)} style={[styles.info, wide && styles.wideCol]}>
          <View style={[styles.titleRow, wide && { marginTop: 0 }]}>
            <Text style={styles.title} accessibilityRole="header">{product.name}</Text>
            <OldPrice product={product} />
            <View style={styles.priceTag}>
              <Text style={styles.priceText}>{formatRupiah(product.price)}</Text>
            </View>
          </View>

          {promoCode && (
            <View style={styles.promo}>
              <Ionicons name="pricetag" size={16} color={Senja.ink} />
              <Text style={styles.promoText}>Pakai kode {promoCode} di keranjang</Text>
            </View>
          )}

          {rating ? (
            <View style={styles.rating}>
              <Stars value={rating.average} />
              <Text style={styles.ratingText}>{rating.average.toFixed(1)} dari {rating.total} ulasan</Text>
            </View>
          ) : (
            <Muted style={{ marginVertical: 8 }}>Belum ada ulasan</Muted>
          )}
          <Text style={styles.desc}>{product.description}</Text>
          {(product.tasting || product.kcal || product.allergens) && (
            <View style={styles.facts}>
              {product.tasting && <Text style={styles.fact}>Rasa: {product.tasting}</Text>}
              {!!product.kcal && <Text style={styles.fact}>±{product.kcal} kkal</Text>}
              {product.allergens && <Text style={styles.fact}>Mengandung: {product.allergens}</Text>}
            </View>
          )}
          {risky.length > 0 && <Notice text={`Hati-hati: menu ini mengandung ${risky.join(', ')}, yang kamu catat sebagai alergi.`} />}
          {soldOut && <Notice text="Lagi habis. Coba menu lain dulu, ya." />}

          <RacikanPicker options={optionsFor(product, menuOptions)} value={racikan} onChange={setChosen} />
          <Btn
            title={savedRacikan.isSaved(product, racikan) ? 'Racikan tersimpan' : 'Simpan racikan ini'}
            icon={savedRacikan.isSaved(product, racikan) ? 'bookmark' : 'bookmark-outline'}
            bg={savedRacikan.isSaved(product, racikan) ? Senja.lilac : Senja.cream}
            small
            style={{ alignSelf: 'flex-start', marginTop: 16 }}
            onPress={() => savedRacikan.toggle(product, racikan)}
          />

          {reviews.length > 0 && (
            <Section title="Kata mereka">
              {reviews.map((r, i) => (
                <Card key={i}>
                  <View style={styles.reviewHead}>
                    <Strong raw style={{ flex: 1 }}>{r.author}</Strong>
                    <Stars value={r.rating} size={14} />
                  </View>
                  {r.tags.length > 0 && <Muted>{r.tags.join(' · ')}</Muted>}
                  {r.comment && <Text raw style={styles.reviewText}>{r.comment}</Text>}
                  {r.photo && <Photo bucket="ulasan" path={r.photo} style={{ marginTop: 10 }} />}
                </Card>
              ))}
            </Section>
          )}

          {wide && addButton}
          </Animated.View>
          </View>
        </ScrollView>

        {!wide && addButton}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 40, paddingTop: 24 },
  wideCol: { flex: 1 },
  info: { paddingRight: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 16 },

  image: { width: '100%', height: 340 },
  topBtn: { position: 'absolute', top: 12 },
  topInner: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },

  qty: { position: 'absolute', bottom: -18, left: '50%', marginLeft: -60, width: 120 },
  qtyInner: { flexDirection: 'row', alignItems: 'center', height: 38 },
  qtySign: { width: 44, lineHeight: 38, textAlign: 'center', fontSize: 20, fontWeight: '900', color: Senja.ink },
  qtyValue: { flex: 1, alignItems: 'center' },
  qtyText: { textAlign: 'center', fontSize: 18, fontWeight: '900', color: Senja.ink },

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
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.pink,
    transform: [{ rotate: '-1.5deg' }],
  },
  promoText: { fontSize: 13, fontWeight: '900', color: Senja.ink },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 },
  ratingText: { fontSize: 13, fontWeight: '800', color: Senja.ink },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  fact: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink, overflow: 'hidden', backgroundColor: Senja.cream, fontSize: 13, fontWeight: '800', color: Senja.ink },
  reviewHead: { flexDirection: 'row', alignItems: 'center' },
  reviewText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: Senja.ink },
  desc: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: Senja.inkSoft },

  button: { paddingVertical: 15, paddingHorizontal: 24, alignItems: 'center' },
  buttonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 18 },
});
