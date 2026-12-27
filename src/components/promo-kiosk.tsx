import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import AddButton from '@/components/add-button';
import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { DOOR, Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { useStyles, useThemeMode } from '@/context/theme';
import { formatRupiah, Product } from '@/data/products';
import { useFadingColor } from '@/hooks/use-fading-color';
import { calendarPage } from '@/lib/cafe-time';
import type { DayPhase } from '@/lib/day-phase';
import { discountPercent } from '@/lib/promo';
import { routes } from '@/lib/routes';

interface PromoKioskProps {
  // Menu yang promo hari ini, dari database.
  products: Product[];
  // Giliran besok dan seterusnya, satu isi per hari.
  upcoming: Product[][];
  phase: DayPhase;
  // Kios sudah terlihat di layar: pintunya boleh digulung naik.
  seen: boolean;
  failed: boolean;
  busy: boolean;
  onRetry: () => void;
  onAdd: (product: Product) => void;
}

// Kios dengan rolling door: pintu hari ini terbuka, pintu hari-hari berikutnya masih tutup.
export default function PromoKiosk({ products, upcoming, phase, seen, failed, busy, onRetry, onAdd }: PromoKioskProps) {
  const styles = useStyles(makeStyles);
  const mode = useThemeMode();
  const door = useFadingColor(DOOR[mode][phase]);
  // Hanya pintu malam di mode terang yang gelap; di mode gelap pintunya selalu cerah.
  const dark = mode === 'light' && phase === 'malam';
  const text = { color: dark ? Fixed.cream : Fixed.ink };
  const cuts = products.map(discountPercent);
  const most = Math.max(...cuts);
  const open = products.length > 0;
  return (
    <View style={styles.kiosk}>
      <Brutal>
        <View style={styles.head}>
          <Animated.View style={[StyleSheet.absoluteFill, door]} />
          <Text style={[styles.title, { color: dark ? Fixed.yellow : Fixed.ink }]} accessibilityRole="header">Promo hari ini</Text>
          {open && <Text style={[styles.note, text]}>{cuts.every((c) => c === most) ? `Diskon ${most}% sampai jam 12 malam.` : `Diskon sampai ${most}%, berakhir jam 12 malam.`}</Text>}
        </View>
        <View style={styles.inside}>
          {open ? (
            <>
              <View style={styles.plank} />
              <View style={styles.shelf}>{products.map((p) => <Item key={p.id} product={p} onAdd={() => onAdd(p)} />)}</View>
            </>
          ) : (
            <View style={styles.empty} />
          )}
          {/* Hari berganti, isinya berganti: pintunya menutup lalu digulung lagi. */}
          <Shutter key={products.map((p) => p.id).join()} open={open && seen} color={door} dark={dark} />
          {!open && (
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{failed ? 'Promonya belum bisa dimuat' : 'Hari ini nggak ada promo'}</Text>
              <Text style={styles.sheetText}>{failed ? 'Cek internetmu, lalu coba lagi.' : 'Cek lagi besok.'}</Text>
              {failed && <Btn title="Coba lagi" busy={busy} onPress={onRetry} style={{ marginTop: 12 }} />}
            </View>
          )}
        </View>
      </Brutal>
      {upcoming.length > 0 && (
        <>
          <Text style={styles.nextTitle} accessibilityRole="header">Giliran berikutnya</Text>
          <View style={styles.doors}>
            {upcoming.map((menu, i) => (
              <View key={i} style={styles.door} accessible>
                <Animated.View style={[StyleSheet.absoluteFill, door]} />
                {/* Satu baris tulisan per bilah, supaya garisnya tidak memotong huruf. */}
                <Slats rows={12} size={LINE} dark={dark} />
                <Text style={[styles.day, { color: dark ? Fixed.yellow : Fixed.ink }]}>{i === 0 ? 'Besok' : calendarPage(Date.now(), i + 1).day}</Text>
                {menu.map((p) => <Text key={p.id} raw style={[styles.dayMenu, text]}>{p.name}</Text>)}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

// Satu menu di rak, dengan label harga yang dijepit di tepi raknya.
function Item({ product, onAdd }: { product: Product; onAdd: () => void }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const soldOut = product.available === false;
  const normal = formatRupiah(product.originalPrice ?? product.price);
  return (
    <View style={styles.item}>
      <Pressable
        style={({ pressed }) => pressed && { opacity: 0.7 }}
        onPress={() => router.push(routes.product(product.id))}
        accessibilityRole="button"
        accessibilityLabel={`${product.name}, ${formatRupiah(product.price)}, ${t(`Harga normal ${normal}`)}${soldOut ? `, ${t('Habis')}` : ''}`}>
        <ProductImage product={product} style={[styles.photo, soldOut && { opacity: 0.45 }]} />
        <View style={styles.tag}>
          <Text raw style={styles.name} numberOfLines={2}>{product.name}</Text>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>{formatRupiah(product.price)}</Text>
          <Text style={styles.old}>{normal}</Text>
        </View>
      </Pressable>
      {soldOut ? <Text style={styles.soldOut}>Habis</Text> : <AddButton name={product.name} style={styles.add} onPress={onAdd} />}
    </View>
  );
}

function Shutter({ open, color, dark }: { open: boolean; color: ReturnType<typeof useFadingColor>; dark: boolean }) {
  const styles = useStyles(makeStyles);
  const [height, setHeight] = useState(0);
  const up = useSharedValue(0);
  useEffect(() => {
    if (open && height) up.value = withDelay(150, withTiming(1, { duration: 750, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), Motion.reduceMotion);
  }, [open, height, up]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: (LIP - height) * up.value }] }), [height]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, roll]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} pointerEvents="none" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, color]} />
      <Slats rows={30} size={14} dark={dark} />
      <View style={styles.bar}><View style={styles.handle} /></View>
    </Animated.View>
  );
}

function Slats({ rows, size, dark }: { rows: number; size: number; dark: boolean }) {
  return (
    <View style={[StyleSheet.absoluteFill, { top: SLAT_TOP }]} aria-hidden>
      {Array.from({ length: rows }, (_, i) => <View key={i} style={{ height: size, borderBottomWidth: 2, borderColor: dark ? 'rgba(255, 241, 220, 0.14)' : 'rgba(30, 16, 36, 0.16)' }} />)}
    </View>
  );
}

const LINE = 21;
const SLAT_TOP = 4;
const PHOTO = 88;
// Bagian pintu yang masih terlihat setelah digulung.
const LIP = 22;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  kiosk: { marginLeft: 16, marginRight: 20, marginTop: 28 },
  head: { paddingHorizontal: 14, paddingTop: 11, paddingBottom: 12, borderBottomWidth: 3, borderColor: Senja.ink },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 },
  note: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  inside: { overflow: 'hidden', backgroundColor: Senja.shelf },
  shelf: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingTop: LIP + 12, paddingBottom: 12 },
  plank: { position: 'absolute', left: 0, right: 0, top: LIP + 12 + PHOTO - 2, height: 16, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.peach },
  item: { flex: 1, maxWidth: 150 },
  photo: { width: '100%', height: PHOTO, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  tag: { marginTop: 3, paddingHorizontal: 6, paddingTop: 5, paddingBottom: 6, borderRadius: 5, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.yellow },
  name: { minHeight: 34, fontSize: 13, lineHeight: 17, fontWeight: '900', color: Fixed.ink },
  price: { marginTop: 2, fontSize: 16.5, lineHeight: 22, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  old: { fontSize: 12, lineHeight: 16, fontWeight: '700', textDecorationLine: 'line-through', color: Fixed.ink },
  add: { alignSelf: 'center', marginTop: 10 },
  soldOut: { marginTop: 10, height: 47, lineHeight: 47, fontSize: 14, fontWeight: '900', textAlign: 'center', color: Senja.ink },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 11, alignItems: 'center', backgroundColor: Senja.ink },
  handle: { width: 46, height: 5, marginTop: 3, borderRadius: 3, backgroundColor: Senja.handle },
  empty: { height: 214 },
  sheet: { position: 'absolute', top: 22, left: 24, right: 24, padding: 14, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.cream, transform: [{ rotate: '-1.5deg' }] },
  sheetTitle: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  sheetText: { marginTop: 2, fontSize: 14, lineHeight: 19, fontWeight: '600', color: Senja.ink },
  nextTitle: { marginTop: 16, marginBottom: 8, fontSize: 15, lineHeight: 20, fontWeight: '900', color: Senja.title },
  doors: { flexDirection: 'row', gap: 8, marginRight: 4 },
  door: { flex: 1, maxWidth: 150, paddingHorizontal: 7, paddingTop: SLAT_TOP, paddingBottom: 10, borderWidth: 3, borderBottomWidth: 9, borderRadius: 8, borderColor: Senja.ink, overflow: 'hidden' },
  day: { fontSize: 16, lineHeight: LINE - 2, marginBottom: 2, fontWeight: '900' },
  dayMenu: { fontSize: 12.5, lineHeight: LINE, fontWeight: '800' },
});
