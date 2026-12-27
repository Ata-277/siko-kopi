import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';
import { formatRupiah } from '@/data/products';

export interface ReceiptItem {
  name: string;
  price: number;
  qty: number;
  detail?: string;
}

interface ReceiptPrinterProps {
  items: ReceiptItem[];
  order: string;
  title?: string;
  footer?: string;
  width?: number;
  discount?: number;
  tip?: number;
  onTear?: () => void;
}

const MONO = Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' });

const barcodeFrom = (order: string) =>
  Array.from({ length: 34 }, (_, i) => ((order.charCodeAt(i % order.length) * (i + 3)) % 4) + 1);

export default function ReceiptPrinter({
  items,
  order,
  title = 'SIKO KOPI',
  footer = 'Makasih udah ngopi di sini!',
  width = 280,
  discount = 0,
  tip = 0,
  onTear,
}: ReceiptPrinterProps) {
  // Struknya selalu kertas putih; hanya tepi printer dan tulisan di luarnya yang ikut tema.
  const palette = usePalette();
  const rise = useRef(new Animated.Value(0)).current;
  const light = useRef(new Animated.Value(0.3)).current;
  const feed = useRef(new Animated.Value(0)).current;
  const tearY = useRef(new Animated.Value(0)).current;
  const [paperHeight, setPaperHeight] = useState<number>(0);
  const [printed, setPrinted] = useState<boolean>(false);
  const [torn, setTorn] = useState<boolean>(false);

  let subtotal = 0;
  for (const item of items) subtotal += item.price * item.qty;

  useEffect(() => {
    if (paperHeight === 0) return;
    const blink = Animated.sequence([
      Animated.timing(light, { toValue: 1, duration: 150, useNativeDriver: false }),
      Animated.timing(light, { toValue: 0.3, duration: 150, useNativeDriver: false }),
    ]);
    const anim = Animated.sequence([
      Animated.timing(rise, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.4)), useNativeDriver: false }),
      Animated.loop(blink, { iterations: 3 }),
      Animated.timing(feed, {
        toValue: 1,
        duration: 900 + items.length * 300,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
    ]);
    anim.start(({ finished }) => {
      if (finished) {
        setPrinted(true);
        light.setValue(1);
      }
    });
    return () => anim.stop();
  }, [paperHeight, items.length, rise, light, feed]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
      onPanResponderMove: (_, g) => tearY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 1.2) {
          Animated.timing(tearY, { toValue: 700, duration: 350, useNativeDriver: false }).start(() => {
            setTorn(true);
            onTear?.();
          });
        } else {
          Animated.spring(tearY, { toValue: 0, useNativeDriver: false }).start();
        }
      },
    })
  ).current;

  const line = (left: string, right: string, bold = false) => (
    <View style={styles.row} key={left + right}>
      <Text style={[styles.text, bold && styles.bold, { flex: 1 }]} numberOfLines={1}>{left}</Text>
      <Text style={[styles.text, bold && styles.bold]}>{right}</Text>
    </View>
  );

  const date = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <View style={{ width, alignItems: 'center' }}>
      <Animated.View
        style={[
          styles.printer,
          {
            borderColor: palette.ink,
            opacity: rise,
            transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
          },
        ]}>
        <View style={styles.printerTop}>
          <Text style={styles.brand}>THERMO-58</Text>
          <Animated.View style={[styles.light, { opacity: light }]} />
        </View>
        <View style={styles.slot} />
      </Animated.View>

      {!torn && (
        <Animated.View
          {...(printed ? pan.panHandlers : {})}
          style={[
            styles.paperClip,
            {
              width: width - 40,
              height: feed.interpolate({ inputRange: [0, 1], outputRange: [0, paperHeight || 1] }),
              transform: [{ translateY: tearY }],
              opacity: tearY.interpolate({ inputRange: [0, 400], outputRange: [1, 0], extrapolate: 'clamp' }),
            },
          ]}>
          <View style={styles.paper} onLayout={(e) => setPaperHeight(e.nativeEvent.layout.height)}>
            <Text style={[styles.text, styles.bold, styles.center, { fontSize: 18 }]}>{title}</Text>
            <Text style={[styles.text, styles.center]}>Kopi senja, harga bersahabat</Text>
            <Text style={styles.dash}>--------------------------------</Text>
            {line(`No. ${order}`, '')}
            <Text style={styles.text}>{date}</Text>
            <Text style={styles.dash}>--------------------------------</Text>
            {items.map((item, i) => (
              <View key={i} style={{ marginBottom: 4 }}>
                <Text style={styles.text} numberOfLines={1}>{item.name}</Text>
                {!!item.detail && <Text style={styles.text}>  {item.detail}</Text>}
                {line(`  ${item.qty} x ${formatRupiah(item.price)}`, formatRupiah(item.qty * item.price))}
              </View>
            ))}
            <Text style={styles.dash}>--------------------------------</Text>
            {line('Subtotal', formatRupiah(subtotal))}
            {line('Ongkir', 'Gratis')}
            {line('Pajak', 'Termasuk')}
            {discount > 0 && line('Potongan', `-${formatRupiah(discount)}`)}
            {tip > 0 && line('Tip barista', formatRupiah(tip))}
            {line('TOTAL', formatRupiah(subtotal - discount + tip), true)}
            <Text style={styles.dash}>--------------------------------</Text>

            <View style={styles.barcode}>
              {barcodeFrom(order).map((w, i) => (
                <View key={i} style={{ width: w, height: 40, marginRight: 2, backgroundColor: i % 2 ? Fixed.ink : 'transparent' }} />
              ))}
            </View>
            <Text style={[styles.text, styles.center, { fontSize: 11 }]}>{order}</Text>
            <Text style={[styles.text, styles.center, { marginTop: 8 }]}>{footer}</Text>

            <View style={styles.zigzag}>
              {Array.from({ length: 22 }, (_, i) => (
                <View key={i} style={[styles.tooth, { backgroundColor: palette.bg }]} />
              ))}
            </View>
          </View>
        </Animated.View>
      )}

      {printed && !torn && <Text style={[styles.hint, { color: palette.ink }]}>Tarik struk ke bawah buat nyobek</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  printer: {
    width: '100%',
    zIndex: 2,
    borderWidth: 3,
    borderRadius: 16,
    backgroundColor: '#3A3340',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  printerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  brand: { color: Fixed.cream, fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  light: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: '#7CFF6B' },
  slot: { height: 10, borderRadius: 5, backgroundColor: Fixed.ink },

  paperClip: { marginTop: -8, overflow: 'hidden' },
  paper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 18,
    backgroundColor: '#FFFBF1',
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderColor: Fixed.ink,
  },
  text: { fontFamily: MONO, fontSize: 12, color: Fixed.ink },
  bold: { fontWeight: '900' },
  center: { textAlign: 'center' },
  dash: { fontFamily: MONO, fontSize: 12, color: Fixed.inkSoft, marginVertical: 4 },
  row: { flexDirection: 'row', gap: 8 },
  barcode: { flexDirection: 'row', justifyContent: 'center', marginTop: 8, overflow: 'hidden' },

  zigzag: { position: 'absolute', left: -3, right: -3, bottom: -6, flexDirection: 'row', justifyContent: 'space-between' },
  tooth: { width: 12, height: 12, transform: [{ rotate: '45deg' }] },

  hint: { marginTop: 12, fontSize: 13, fontWeight: '800' },
});
