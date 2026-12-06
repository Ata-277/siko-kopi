import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import ProductImage from '@/components/product-image';
import ReceiptPrinter, { ReceiptItem } from '@/components/receipt-printer';
import SunsetBackground from '@/components/sunset-background';
import { colorAt, Img, Senja } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { formatRupiah } from '@/data/products';

export default function OrderScreen() {
  const { items, totalPrice, increaseQty, decreaseQty, placeOrder } = useCart();
  const [done, setDone] = useState<boolean>(false); // true = pesanan baru dikonfirmasi
  const [receipt, setReceipt] = useState<{ order: string; items: ReceiptItem[] } | null>(null);
  const [printKey, setPrintKey] = useState<number>(0); // ganti nilai = cetak ulang
  const [promo, setPromo] = useState<string>('');
  const [promoMsg, setPromoMsg] = useState<string>('');

  // useEffect: kalau pengguna menambah item baru, tampilan "berhasil" direset
  useEffect(() => {
    if (items.length > 0) {
      setDone(false);
    }
  }, [items]);

  // Konfirmasi pembayaran pakai sidik jari / Face ID (expo-local-authentication).
  // HP tanpa biometrik terdaftar: fallback ke PIN/pola layar HP.
  const handleConfirm = async () => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    if (hasHardware && isEnrolled) {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Bayar ${formatRupiah(totalPrice)}`,
        cancelLabel: 'Batal',
        fallbackLabel: 'Pakai PIN',
      });
      if (!result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (result.error !== 'user_cancel' && result.error !== 'system_cancel') {
          Alert.alert('Verifikasi gagal', 'Pembayaran dibatalkan, coba lagi');
        }
        return;
      }
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    confirmOrder();
  };

  const confirmOrder = () => {
    // Simpan isi pesanan sebelum keranjang dikosongkan, buat dicetak di struk
    setReceipt({
      order: `SK-${String(Date.now()).slice(-6)}`,
      items: items.map((i) => ({ name: i.product.name, price: i.product.price, qty: i.quantity })),
    });
    setPrintKey((k) => k + 1);
    placeOrder();
    setDone(true);
  };

  const applyPromo = () => {
    setPromoMsg(promo.trim() === '' ? 'Isi kodenya dulu' : 'Kode ini nggak berlaku');
  };

  const header = (
    <View style={styles.header}>
      <Brutal bg={Senja.yellow} radius={10} offset={3} innerStyle={styles.back} onPress={() => router.navigate('/')}>
        <Image source={Img.back2} style={styles.backIcon} />
      </Brutal>
      <Text style={styles.headerTitle}>Keranjang</Text>
    </View>
  );

  // ----- Tampilan setelah konfirmasi: struk dicetak -----
  if (done && items.length === 0 && receipt) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1 }} edges={['top']}>
          <ScrollView contentContainerStyle={styles.doneContent} showsVerticalScrollIndicator={false}>
            <View style={styles.doneTag}>
              <Ionicons name="checkmark-circle" size={20} color={Senja.ink} />
              <Text style={styles.doneTagText}>Pesanan masuk, lagi dicetak</Text>
            </View>

            <ReceiptPrinter key={printKey} order={receipt.order} items={receipt.items} />

            <View style={styles.actions}>
              {/* router.replace: ganti halaman, jadi tidak bisa kembali ke keranjang lama */}
              <Brutal bg={Senja.orange} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => router.replace('/user')}>
                <Text style={styles.buttonText}>Lihat riwayat</Text>
              </Brutal>
              <Brutal bg={Senja.cream} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => router.navigate('/menu')}>
                <Text style={styles.buttonText}>Pesan lagi</Text>
              </Brutal>
            </View>
            <Text style={styles.reprint} onPress={() => setPrintKey((k) => k + 1)}>Cetak ulang struk</Text>
          </ScrollView>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  // ----- Keranjang kosong -----
  if (items.length === 0) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1, padding: 16 }} edges={['top']}>
          {header}
          <View style={styles.center}>
            <Brutal bg={Senja.lilac} style={{ alignSelf: 'stretch' }} innerStyle={styles.doneBox}>
              <Image source={Img.cart} style={{ width: 80, height: 70, tintColor: Senja.ink }} />
              <Text style={styles.bigText}>Keranjang masih kosong</Text>
            </Brutal>
            <Brutal bg={Senja.orange} style={{ alignSelf: 'stretch', marginTop: 16 }} innerStyle={styles.button} onPress={() => router.navigate('/menu')}>
              <Text style={styles.buttonText}>Pilih menu</Text>
            </Brutal>
          </View>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  // ----- Keranjang berisi -----
  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {header}

          {items.map((item, i) => (
            <Brutal key={item.product.id} bg={colorAt(i)} style={{ marginBottom: 14 }} innerStyle={styles.item}>
              <ProductImage product={item.product} style={styles.itemImage} />
              <View style={styles.itemInfo}>
                <Text style={styles.itemTitle}>{item.product.name}</Text>
                <Text style={styles.itemPrice}>{formatRupiah(item.product.price)}</Text>
                <Text style={styles.itemTotal}>{formatRupiah(item.quantity * item.product.price)}</Text>
              </View>
              <View style={styles.qty}>
                <Brutal bg={Senja.cream} radius={8} offset={2} innerStyle={styles.qtyBtn} onPress={() => decreaseQty(item.product.id)}>
                  <Text style={styles.qtySign}>-</Text>
                </Brutal>
                <Text style={styles.qtyText}>{item.quantity}</Text>
                <Brutal bg={Senja.orange} radius={8} offset={2} innerStyle={styles.qtyBtn} onPress={() => increaseQty(item.product.id)}>
                  <Text style={styles.qtySign}>+</Text>
                </Brutal>
              </View>
            </Brutal>
          ))}

          {/* Kolom kode promo */}
          <Brutal bg={Senja.cream} style={{ marginTop: 6 }} innerStyle={styles.promo}>
            <TextInput
              value={promo}
              onChangeText={(t) => {
                setPromo(t);
                setPromoMsg('');
              }}
              placeholder="Punya kode promo?"
              placeholderTextColor={Senja.inkSoft}
              style={styles.promoInput}
            />
            <Brutal bg={Senja.pink} radius={8} offset={2} innerStyle={styles.apply} onPress={applyPromo}>
              <Text style={styles.applyText}>Pakai</Text>
            </Brutal>
          </Brutal>
          {promoMsg !== '' && <Text style={styles.promoMsg}>{promoMsg}</Text>}

          <Brutal bg={Senja.cream} style={{ marginTop: 16 }} innerStyle={styles.bill}>
            <View style={styles.line}>
              <Text style={styles.label}>Subtotal</Text>
              <Text style={styles.value}>{formatRupiah(totalPrice)}</Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.label}>Ongkir</Text>
              <Text style={styles.value}>Gratis</Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.label}>Pajak</Text>
              <Text style={styles.value}>Udah termasuk</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.line}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalLabel}>{formatRupiah(totalPrice)}</Text>
            </View>
          </Brutal>

          <Brutal bg={Senja.orange} style={{ marginTop: 16 }} innerStyle={styles.button} onPress={handleConfirm}>
            <Text style={styles.buttonText}>Pesan sekarang</Text>
          </Brutal>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 110 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  doneContent: { alignItems: 'center', padding: 16, paddingBottom: 120 },
  doneTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.yellow,
    transform: [{ rotate: '-2deg' }],
  },
  doneTagText: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  reprint: { marginTop: 16, fontSize: 14, fontWeight: '800', color: Senja.ink, textDecorationLine: 'underline' },
  doneBox: { alignItems: 'center', gap: 8, padding: 24 },
  bigText: { fontSize: 22, fontWeight: '900', color: Senja.ink, textAlign: 'center' },
  muted: { fontSize: 15, fontWeight: '700', color: Senja.inkSoft },
  actions: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', marginTop: 16 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  backIcon: { width: 34, height: 34 },
  headerTitle: { fontSize: 30, fontWeight: '900', color: Senja.ink },

  item: { flexDirection: 'row', padding: 10 },
  itemImage: { width: 90, height: 90, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  itemInfo: { flex: 1, marginHorizontal: 12, justifyContent: 'space-between' },
  itemTitle: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  itemPrice: { fontSize: 13, color: Senja.inkSoft },
  itemTotal: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  qty: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6 },
  qtyBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  qtySign: { fontSize: 18, fontWeight: '900', color: Senja.ink },
  qtyText: { minWidth: 20, textAlign: 'center', fontSize: 17, fontWeight: '900', color: Senja.ink },

  promo: { flexDirection: 'row', alignItems: 'center', height: 54, paddingHorizontal: 6 },
  promoInput: { flex: 1, minWidth: 0, paddingHorizontal: 8, fontSize: 15, fontWeight: '600', color: Senja.ink },
  apply: { width: 90, height: 36, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  promoMsg: { marginTop: 6, fontSize: 13, fontWeight: '800', color: Senja.ink },

  bill: { padding: 16, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 14, fontWeight: '600', color: Senja.inkSoft },
  value: { fontSize: 15, fontWeight: '800', color: Senja.ink },
  divider: { height: 3, backgroundColor: Senja.ink, marginVertical: 4 },
  totalLabel: { fontSize: 19, fontWeight: '900', color: Senja.ink },

  button: { paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 17 },
});
