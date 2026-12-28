import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Reveal } from '@/components/auth-form';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { ThemeScope, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { useFadingColor } from '@/hooks/use-fading-color';
import { expiryLabel } from '@/lib/cafe-time';
import type { Voucher } from '@/lib/rewards';

const worth = (v: Voucher) => (v.kind === 'free_drink' ? 'Gratis' : v.kind === 'percent' ? `${v.value}%` : `${String(v.value / 1000).replace('.', ',')}rb`);
const minimum = (v: Voucher) => (v.min_total > 0 ? `Belanja minimal ${formatRupiah(v.min_total)}` : 'Tanpa minimal belanja');
const cap = (v: Voucher) => (v.product_ids ? 'Ukuran besar dan tambahan dibayar terpisah.' : v.kind !== 'amount' && v.max_discount ? `Potongan paling banyak ${formatRupiah(v.max_discount)}` : null);

interface CouponProps {
  voucher: Voucher;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

// Kupon ringkas: nilainya di potongan kiri, tombolnya baru muncul saat ditekan.
// Kertasnya cerah di kedua mode; hanya tepinya yang ikut tema.
export default function Coupon({ voucher: v, open, onToggle, children }: CouponProps) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const given = !!v.gift_code;
  const expiry = expiryLabel(v.expires_at);
  const flip = useSharedValue(open ? -1 : 1);
  useEffect(() => {
    flip.value = withTiming(open ? -1 : 1, { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [open, flip]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ scaleY: flip.value }] }));
  const press = useSharedValue(0);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.025 }] }));
  const hold = { onPressIn: () => { press.value = withSpring(1, Motion.springPress); }, onPressOut: () => { press.value = withSpring(0, Motion.springPress); } };
  // Dikadokan = kertasnya memudar jadi putih.
  const paper = useFadingColor(given ? Fixed.field : Fixed.yellow);
  const stub = useFadingColor(given ? Fixed.lilac : v.kind === 'free_drink' ? Fixed.pink : Fixed.orange);
  const status = given ? 'Belum diambil temanmu' : minimum(v);
  const label = `${t(v.title)}, ${t(worth(v))}. ${t(status)}. ${t(expiry.text)}`;
  return (
    <Animated.View style={[styles.coupon, paper, pressed]}>
      {/* Potongan nilai ikut bisa ditekan, tapi pembaca layar cukup menemukan satu tombol. */}
      <Animated.View style={[styles.stub, stub]}>
        <Pressable onPress={onToggle} {...hold} accessible={false} tabIndex={-1} aria-hidden style={styles.stubPress}>
          <Text style={styles.worth} numberOfLines={1} adjustsFontSizeToFit>{worth(v)}</Text>
        </Pressable>
      </Animated.View>
      <View style={styles.tear}><View style={styles.tearBox} /></View>
      <View style={{ flex: 1 }}>
        <Pressable onPress={onToggle} {...hold} accessibilityRole="button" accessibilityLabel={label} aria-expanded={open} style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{v.title}</Text>
            <Text style={styles.text}>{status}</Text>
            <Text style={[styles.text, expiry.soon && styles.soon]}>{expiry.text}</Text>
          </View>
          <Animated.View style={chevron}><Ionicons name="chevron-down" size={22} color={Fixed.ink} /></Animated.View>
        </Pressable>
        <Reveal open={open}>
          <View style={styles.more}>
            {given && <Text raw style={styles.code} selectable>{v.gift_code}</Text>}
            {cap(v) && <Text style={styles.text}>{cap(v)}</Text>}
            <ThemeScope mode="light">{children}</ThemeScope>
          </View>
        </Reveal>
      </View>
      <View style={[styles.notch, styles.notchTop]} />
      <View style={[styles.notch, styles.notchBottom]} />
    </Animated.View>
  );
}

const STUB = 84;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  coupon: { flexDirection: 'row', marginBottom: 12, borderRadius: 12, borderWidth: 3, borderColor: Senja.ink },
  stubPress: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  stub: { width: STUB, borderTopLeftRadius: 8, borderBottomLeftRadius: 8 },
  worth: { fontSize: 23, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6, color: Fixed.ink },
  // Garis putus = tepi kiri kotak yang sisanya dipotong: Android tidak menggambar garis putus di satu sisi saja.
  tear: { width: 2, overflow: 'hidden' },
  tearBox: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: Fixed.ink },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingLeft: 14, paddingRight: 10 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Fixed.ink },
  text: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: Fixed.ink },
  soon: { fontWeight: '900', textDecorationLine: 'underline' },
  more: { paddingLeft: 14, paddingRight: 14, paddingBottom: 14 },
  code: { marginBottom: 2, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: 1, color: Fixed.ink },
  // Setengah lingkaran sewarna halaman yang menutup garis tepi kupon.
  notch: { position: 'absolute', left: STUB - 9, width: 20, height: 11, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  notchTop: { top: -3, borderTopWidth: 0, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  notchBottom: { bottom: -3, borderBottomWidth: 0, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
});
