import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import RollingNumber from '@/components/rolling-number';
import { Text } from '@/components/text';
import { Motion } from '@/constants/motion';
import { Fixed, Metric, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { useCart } from '@/context/cart-context';
import { useT } from '@/context/language';
import { formatRupiah } from '@/data/products';
import { routes } from '@/lib/routes';

// Bilah keranjang. Hilang saat keranjang kosong, jadi tidak memakan tempat.
// inset = dipasang di dasar layar tanpa tab bar, jadi beri jarak dari tombol navigasi HP.
export default function CartStrip({ inset }: { inset?: boolean }) {
  const styles = useStyles(makeStyles);
  const { bottom } = useSafeAreaInsets();
  const { totalItems, totalPrice } = useCart();
  const t = useT();
  if (totalItems === 0) return null;
  return (
    <Pressable
      style={({ pressed }) => [styles.strip, inset && { paddingBottom: bottom }, pressed && { backgroundColor: Fixed.peach }]}
      onPress={() => router.navigate(routes.cart)}
      accessibilityRole="button"
      accessibilityLabel={t(`Keranjang, ${totalItems} item`)}>
      <View style={styles.stripRow}>
        <CartCount count={totalItems} />
        <Text style={[styles.stripText, { flex: 1 }]}>Lihat keranjang</Text>
        <RollingNumber value={totalPrice} format={formatRupiah} style={styles.stripText} />
        <Ionicons name="chevron-forward" size={20} color={Fixed.ink} />
      </View>
    </Pressable>
  );
}

// "Meletup" sebentar tiap jumlah berubah: umpan balik bahwa item masuk keranjang.
function CartCount({ count }: { count: number }) {
  const styles = useStyles(makeStyles);
  const scale = useSharedValue(1);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.value = withSequence(withSpring(1.25, Motion.springSoft), withSpring(1, Motion.springSoft));
  }, [count, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.count, pop]}>
      <RollingNumber value={count} style={styles.countText} />
    </Animated.View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  strip: { backgroundColor: Fixed.orange, borderTopWidth: Metric.border, borderColor: Senja.ink },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16 },
  stripText: { fontSize: 15, fontWeight: '900', color: Fixed.ink },
  count: { minWidth: 28, height: 28, paddingHorizontal: 6, borderRadius: 8, backgroundColor: Fixed.ink, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 14, fontWeight: '900', color: Fixed.yellow },
});
