import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import BillCard from '@/components/bill-card';
import Brutal from '@/components/brutal';
import CheckoutMethod, { emptyMethod, MethodState } from '@/components/checkout-method';
import OldPrice from '@/components/old-price';
import ProductImage from '@/components/product-image';
import ReceiptPrinter, { ReceiptItem } from '@/components/receipt-printer';
import RollingNumber from '@/components/rolling-number';
import { Btn } from '@/components/ui';
import VoucherPicker, { Deal } from '@/components/voucher-picker';
import { fadeOut, layoutShift, staggerIn } from '@/constants/motion';
import SunsetBackground from '@/components/sunset-background';
import { colorAt, Fixed, Img, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useCart } from '@/context/cart-context';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useConfig } from '@/context/config-context';
import { usePreferences } from '@/context/preferences-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah, Product } from '@/data/products';
import { useScannedTable } from '@/hooks/use-scanned-table';
import { useVouchers } from '@/hooks/use-vouchers';
import { dateTimeWib } from '@/lib/cafe-time';
import { billOf, blockedReason as reasonFor, confirmIdentity, orderExtra } from '@/lib/checkout';
import { showMessage } from '@/lib/confirm';
import { discountOf, isUsable } from '@/lib/rewards';
import { scheduleEtaReminder } from '@/lib/notifications';
import { estimateFinish, orderErrorMessage } from '@/lib/order-workflow';
import { routes } from '@/lib/routes';
import { setScannedTable } from '@/lib/table-session';
import { logEvent } from '@/lib/telemetry';

export default function OrderScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { items, totalPrice, addToCart, increaseQty, decreaseQty, placeOrder } = useCart();
  const [done, setDone] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<{ order: string; items: ReceiptItem[]; discount: number; tip: number; queueNo: number | null } | null>(null);
  const [printKey, setPrintKey] = useState<number>(0);
  const [placing, setPlacing] = useState<boolean>(false);
  const placingRef = useRef(false);
  const { isOnline, feature } = useConfig();
  const { user } = useAuth();
  const { branch, info, status, reload: reloadCafe } = useCafe();
  const { products, popularIds } = useProducts();
  const { rememberAddress } = usePreferences();
  const { vouchers, reload: reloadVouchers } = useVouchers();
  const [method, setMethod] = useState<MethodState>(emptyMethod);
  const [deal, setDeal] = useState<Deal | null>(null);
  const checkoutOpen = feature('checkout');
  const { fulfillment, address, pickupAt } = method;

  useScannedTable(setMethod);

  const maxDrinkPrice = Math.max(0, ...items.filter((i) => i.product.category !== 'makanan' && i.product.category !== 'merch').map((i) => i.unitPrice));
  // Dibuka dari dompet voucher: pasang sekali. Kalau belanjaannya belum cukup, kekurangannya tertulis di daftar voucher.
  const { voucher: wanted } = useLocalSearchParams<{ voucher?: string }>();
  const applied = useRef(false);
  useEffect(() => {
    if (!wanted || applied.current) return;
    const voucher = vouchers.find((v) => v.id === wanted && isUsable(v) && discountOf(v, totalPrice, maxDrinkPrice) > 0);
    if (!voucher) return;
    applied.current = true;
    setDeal((now) => now ?? { type: 'voucher', voucher });
  }, [wanted, vouchers, totalPrice, maxDrinkPrice]);

  const bill = billOf(totalPrice, maxDrinkPrice, method, deal);
  const payable = bill.total;
  const blockedReason = reasonFor({
    isOnline,
    checkoutOpen,
    soldOut: items.some((i) => i.soldOut || i.unavailable),
    hasBranch: !!branch,
    status,
    method,
    dealTooSmall: !!deal && bill.dealOff === 0,
  });
  const canCheckout = blockedReason === null;

  // Tawaran sebelum bayar: makanan dulu, lalu menu terlaris yang belum ada di keranjang.
  const inCart = new Set(items.map((i) => i.product.id));
  const suggestions = [...products.filter((p) => p.category === 'makanan'), ...popularIds.map((id) => products.find((p) => p.id === id))]
    .filter((p, i, all): p is Product => !!p && p.available !== false && !inCart.has(p.id) && all.indexOf(p) === i)
    .slice(0, 4);

  useEffect(() => {
    if (items.length > 0) {
      setDone(false);
    }
  }, [items]);

  const handleConfirm = async () => {
    if (placingRef.current || !canCheckout) return;
    placingRef.current = true;
    setPlacing(true);
    logEvent('checkout', `mulai bayar ${items.length} item`);
    try {
      if (await confirmIdentity(payable)) await confirmOrder();
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  // Pesanan dibuat di server; status selanjutnya diubah admin dan dikirim sebagai notifikasi.
  const confirmOrder = async () => {
    if (!branch) return;
    const snapshot = items.map((i) => ({ name: i.product.name, price: i.unitPrice, qty: i.quantity, detail: i.detail }));
    try {
      const order = await placeOrder({
        branchId: branch.id,
        fulfillment,
        deliveryAddress: fulfillment === 'delivery' ? address.trim() : undefined,
        extra: orderExtra(method, deal),
      });
      if (fulfillment === 'delivery') rememberAddress(address.trim());
      setDeal(null);
      setScannedTable(null);
      setMethod((m) => ({ ...emptyMethod, fulfillment: m.fulfillment, address: m.address }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setReceipt({ order: order.code, items: snapshot, discount: order.discount ?? 0, tip: order.tip ?? 0, queueNo: order.queue_no ?? null });
      const eta = estimateFinish(order, snapshot.reduce((n, i) => n + i.qty, 0), Date.now(), Date.now());
      if (eta && !order.pickup_at) scheduleEtaReminder(order, eta.finishAt);
      logEvent('checkout', `pesanan ${order.code} dibuat`);
      setPrintKey((k) => k + 1);
      setDone(true);
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      logEvent('checkout', `gagal: ${error instanceof Error ? error.message : 'unknown'}`);
      showMessage('Pesanan belum terkirim', orderErrorMessage(error));
      // Bisa jadi jam buka, stok, atau voucher berubah sejak layar dibuka.
      reloadCafe();
      reloadVouchers();
    }
  };

  const header = (
    <View style={styles.header}>
      <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.home))}>
        <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
      </Brutal>
      <Text style={styles.headerTitle} accessibilityRole="header">Keranjang</Text>
    </View>
  );

  if (done && items.length === 0 && receipt) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={styles.doneContent} showsVerticalScrollIndicator={false}>
            <View style={styles.doneTag}>
              <Ionicons name="checkmark-circle" size={20} color={Senja.ink} />
              <Text style={styles.doneTagText}>{receipt.queueNo ? `Pesanan masuk. Antreanmu nomor ${receipt.queueNo}` : 'Pesanan masuk, lagi dicetak'}</Text>
            </View>

            <ReceiptPrinter key={printKey} order={receipt.order} items={receipt.items} discount={receipt.discount} tip={receipt.tip} />

            {feature('orderTracking') && (
            <Brutal bg={Senja.yellow} style={styles.trackBtn} innerStyle={styles.trackInner} label={`Lacak pesanan ${receipt.order}`} onPress={() => router.push(routes.order(receipt.order))}>
              <Ionicons name="time-outline" size={20} color={Senja.ink} />
              <Text style={styles.buttonText}>Lacak pesanan</Text>
            </Brutal>
            )}

            <View style={styles.actions}>
              <Brutal bg={Senja.orange} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => router.dismissTo(routes.home)}>
                <Text style={styles.buttonText}>Ke beranda</Text>
              </Brutal>
              <Brutal bg={Senja.cream} style={{ flex: 1 }} innerStyle={styles.button} onPress={() => router.dismissTo(routes.menu)}>
                <Text style={styles.buttonText}>Tambah pesanan</Text>
              </Brutal>
            </View>
            <Text style={styles.reprint} onPress={() => setPrintKey((k) => k + 1)}>Cetak ulang struk</Text>
          </ScrollView>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  if (items.length === 0) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={{ flex: 1, padding: 16 }} edges={['top', 'bottom']}>
          {header}
          <View style={styles.center}>
            <Brutal bg={Senja.lilac} style={{ alignSelf: 'stretch' }} innerStyle={styles.doneBox}>
              <Image source={Img.cart} style={{ width: 80, height: 70, tintColor: Senja.ink }} />
              <Text style={styles.bigText}>Keranjang masih kosong</Text>
            </Brutal>
            <Brutal bg={Senja.orange} style={{ alignSelf: 'stretch', marginTop: 16 }} innerStyle={styles.button} onPress={() => router.dismissTo(routes.menu)}>
              <Text style={styles.buttonText}>Pilih menu</Text>
            </Brutal>
          </View>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {header}

          {items.map((item, i) => (
            <Animated.View key={item.key} entering={staggerIn(i)} exiting={fadeOut} layout={layoutShift}>
            <Brutal bg={colorAt(i, Senja)} style={{ marginBottom: 14 }} innerStyle={styles.itemCard}>
              <View style={styles.item}>
              <ProductImage product={item.product} style={styles.itemImage} />
              <View style={styles.itemInfo}>
                <Text style={styles.itemTitle}>{item.product.name}</Text>
                <OldPrice product={item.product} />
                <Text style={styles.itemPrice}>{formatRupiah(item.unitPrice)}</Text>
                <RollingNumber value={item.quantity * item.unitPrice} format={formatRupiah} style={styles.itemTotal} />
              </View>
              <View style={styles.qty}>
                <Brutal bg={Senja.cream} radius={8} offset={2} innerStyle={styles.qtyBtn} label={`Kurangi ${item.product.name}`} onPress={() => decreaseQty(item.key)}>
                  <Text style={styles.qtySign}>-</Text>
                </Brutal>
                <RollingNumber value={item.quantity} style={styles.qtyText} accessibilityLabel={`Jumlah ${item.quantity}`} />
                <Brutal bg={Senja.orange} radius={8} offset={2} innerStyle={styles.qtyBtn} label={`Tambah ${item.product.name}`} onPress={() => increaseQty(item.key)}>
                  <Text style={styles.qtySign}>+</Text>
                </Brutal>
              </View>
              </View>
              {item.detail !== '' && <Text style={styles.itemDetail}>{item.detail}</Text>}
              {item.soldOut && <Text style={styles.itemUnavailable}>{item.product.available !== false ? `Tinggal ${item.product.stockLeft}. Kurangi jumlahnya, ya.` : 'Menu ini baru saja habis. Hapus dulu, ya.'}</Text>}
              {item.unavailable && <Text style={styles.itemUnavailable}>Pilihan racikan habis. Hapus lalu pilih yang lain.</Text>}
            </Brutal>
            </Animated.View>
          ))}

          {/* Bagian bawah ikut naik mulus saat ada item yang dihapus. */}
          <Animated.View layout={layoutShift}>
          {suggestions.length > 0 && (
            <View style={styles.suggest}>
              <Text style={styles.sectionTitle}>Sekalian ini?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.suggestList}>
                {suggestions.map((p) => (
                  <Brutal key={p.id} bg={Senja.cream} radius={10} offset={3} innerStyle={styles.suggestCard} label={`Tambah ${p.name}, ${formatRupiah(p.price)}`} onPress={() => addToCart(p)}>
                    <ProductImage product={p} style={styles.suggestImage} />
                    <View>
                      <Text style={styles.suggestName} numberOfLines={1}>{p.name}</Text>
                      <Text style={styles.suggestPrice}>+ {formatRupiah(p.price)}</Text>
                    </View>
                  </Brutal>
                ))}
              </ScrollView>
            </View>
          )}

          <Btn title="Patungan bareng teman" icon="people-outline" bg={Senja.lilac} small style={{ alignSelf: 'flex-start', marginTop: 16 }} onPress={() => router.push(routes.group)} />

          <CheckoutMethod value={method} onChange={setMethod} />
          {user && info && <VoucherPicker vouchers={vouchers} subtotal={totalPrice} maxDrinkPrice={maxDrinkPrice} value={deal} onChange={setDeal} />}

          <BillCard bill={bill} />

          {!user ? (
            <Btn title="Masuk untuk memesan" icon="log-in-outline" style={{ marginTop: 16 }} onPress={() => router.push('/login')} />
          ) : (
            <>
              {blockedReason && (
                <View style={styles.blocked} accessibilityRole="alert">
                  <Ionicons name={isOnline ? 'alert-circle' : 'cloud-offline'} size={18} color={Senja.ink} />
                  <Text style={styles.blockedText}>{blockedReason}</Text>
                </View>
              )}
              <Brutal
                bg={Senja.orange}
                style={{ marginTop: 16 }}
                innerStyle={styles.button}
                label={`${pickupAt ? 'Jadwalkan' : 'Pesan sekarang'}, total ${formatRupiah(payable)}`}
                onPress={handleConfirm}
                disabled={placing || !canCheckout}>
                <Text style={styles.buttonText}>{placing ? 'Memproses...' : pickupAt ? `Pesan untuk ${dateTimeWib(pickupAt).replace(/^(Hari ini|Besok)/, (d) => d.toLowerCase())}` : 'Pesan sekarang'}</Text>
              </Brutal>
            </>
          )}
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  suggest: { marginTop: 4 },
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  suggestList: { gap: 10, paddingHorizontal: 16, paddingBottom: 4 },
  suggestCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingRight: 14 },
  suggestImage: { width: 48, height: 48, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  suggestName: { maxWidth: 130, fontSize: 14, fontWeight: '900', color: Senja.ink },
  suggestPrice: { fontSize: 13, fontWeight: '800', color: Senja.inkSoft },
  itemDetail: { marginTop: 8, fontSize: 12, lineHeight: 17, fontWeight: '700', color: Senja.ink },
  itemUnavailable: { marginTop: 2, fontSize: 12, fontWeight: '900', color: Senja.danger },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  doneContent: { alignItems: 'center', padding: 16, paddingBottom: 32 },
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
  blocked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    padding: 12,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: Senja.ink,
    backgroundColor: Senja.pink,
  },
  blockedText: { flex: 1, fontSize: 13, fontWeight: '800', color: Senja.ink },
  trackBtn: { alignSelf: 'stretch', marginTop: 20 },
  trackInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  reprint: { marginTop: 16, fontSize: 14, fontWeight: '800', color: Senja.ink, textDecorationLine: 'underline' },
  doneBox: { alignItems: 'center', gap: 8, padding: 24 },
  bigText: { fontSize: 22, fontWeight: '900', color: Senja.ink, textAlign: 'center' },
  muted: { fontSize: 15, fontWeight: '700', color: Senja.inkSoft },
  actions: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', marginTop: 16 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 30, fontWeight: '900', color: Senja.ink },

  itemCard: { padding: 10 },
  item: { flexDirection: 'row' },
  itemImage: { width: 90, height: 90, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink },
  itemInfo: { flex: 1, marginHorizontal: 12, justifyContent: 'space-between' },
  itemTitle: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  itemPrice: { fontSize: 13, color: Senja.inkSoft },
  itemTotal: { fontSize: 16, fontWeight: '900', color: Senja.ink },
  qty: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6 },
  qtyBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  qtySign: { fontSize: 18, fontWeight: '900', color: Senja.ink },
  qtyText: { minWidth: 20, textAlign: 'center', fontSize: 17, fontWeight: '900', color: Senja.ink },

  sectionTitle: { marginTop: 6, marginBottom: 10, fontSize: 16, fontWeight: '900', color: Senja.ink },

  button: { paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: Senja.ink, fontWeight: '900', fontSize: 17 },
});
