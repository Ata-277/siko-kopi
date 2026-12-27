import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { AuthInput } from '@/components/auth-form';
import BillCard from '@/components/bill-card';
import CheckoutMethod, { emptyMethod, MethodState } from '@/components/checkout-method';
import GroupBill from '@/components/group-bill';
import GroupTable, { Seat } from '@/components/group-table';
import PopIn from '@/components/pop-in';
import RollingNumber from '@/components/rolling-number';
import Skeleton from '@/components/skeleton';
import Rise from '@/components/rise';
import SubPage, { WallText } from '@/components/sub-page';
import { Btn, Notice, SheetTitle } from '@/components/ui';
import VoucherPicker, { Deal } from '@/components/voucher-picker';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useCart } from '@/context/cart-context';
import { useConfig } from '@/context/config-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah } from '@/data/products';
import { useScannedTable } from '@/hooks/use-scanned-table';
import { useVouchers } from '@/hooks/use-vouchers';
import { cafeError } from '@/lib/cafe-api';
import { clockWib } from '@/lib/cafe-time';
import { billOf, blockedReason, confirmIdentity, orderExtra } from '@/lib/checkout';
import { confirmAction, showMessage } from '@/lib/confirm';
import { translate } from '@/lib/i18n';
import { addGroupItems, amountsByMember, createGroup, fetchGroup, Group, joinGroup, leaveGroup, placeGroupOrder, removeGroupItem, splitBill } from '@/lib/group-api';
import { orderErrorMessage, statusLabel } from '@/lib/order-workflow';
import { isDrink } from '@/lib/rewards';
import { routes } from '@/lib/routes';
import { setScannedTable } from '@/lib/table-session';

// shortcut: isi grup dicek ulang tiap 5 detik; ganti ke Realtime kalau pemakainya sudah banyak.
const POLL_MS = 5000;

export default function GroupOrderScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { user, profile } = useAuth();
  const userId = user?.id;
  const { branch, info, status } = useCafe();
  const { isOnline, feature } = useConfig();
  const { items: cart, clearCart, reloadOrders } = useCart();
  const { allProducts: products, menuOptions, live: menuLive } = useProducts();
  const { vouchers } = useVouchers();
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [method, setMethod] = useState<MethodState>(emptyMethod);
  const [deal, setDeal] = useState<Deal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [groupFailed, setGroupFailed] = useState(false);
  // Kode teman yang salah: pesannya di kolomnya, bukan di atas halaman.
  const [codeError, setCodeError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const seq = useRef(0);
  useScannedTable(setMethod);

  const load = useCallback(async () => {
    if (!userId) return;
    const mine = ++seq.current;
    try {
      const next = await fetchGroup();
      // Jawaban lama yang datang terlambat tidak boleh menimpa yang baru.
      if (mine !== seq.current) return;
      setGroup(next);
      setGroupFailed(false);
    } catch {
      if (mine === seq.current) setGroupFailed(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const act = async (fn: () => Promise<unknown>, message = cafeError) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const share = (g: Group) => {
    const message = translate(`Patungan kopi yuk! Buka Siko Kopi, masuk ke Patungan, lalu isi kode ${g.code}. Ditutup jam ${clockWib(g.expires_at)}.`);
    Share.share({ message }).catch(() => showMessage('Kirim ini ke temanmu', message));
  };

  const addCart = (g: Group) =>
    act(async () => {
      if (!menuLive) throw new Error('menu_offline');
      await addGroupItems(g.id, cart.map((i) => ({ productId: i.product.id, quantity: i.quantity, options: i.options, note: i.note })));
      clearCart();
    }, (e) => (/group_/.test(String(e)) ? cafeError(e) : orderErrorMessage(e)));

  const leave = async (g: Group, host: boolean) => {
    const ok = host
      ? await confirmAction('Bubarkan patungan?', 'Semua pesanan temanmu di patungan ini ikut hilang.', 'Bubarkan')
      : await confirmAction('Keluar dari patungan?', 'Pesananmu di patungan ini dihapus.', 'Keluar');
    if (ok) await act(() => leaveGroup(g.id));
  };

  const subtotal = group ? group.items.reduce((n, i) => n + i.unit_price * i.quantity, 0) : 0;
  const drinks = (group?.items ?? []).filter((i) => isDrink(i.category)).map((i) => ({ id: i.product_id, price: i.unit_price, base: products.find((p) => p.id === i.product_id)?.price ?? i.unit_price }));
  const bill = billOf(subtotal, drinks, method, deal);
  const reason = blockedReason({
    isOnline,
    checkoutOpen: feature('checkout'),
    soldOut: !!group?.items.some((i) => !i.available),
    hasBranch: !!branch,
    status,
    method,
    dealTooSmall: !!deal && bill.dealOff === 0,
  });

  const order = async (g: Group) => {
    if (busy) return;
    if (!(await confirmIdentity(bill.total))) return;
    await act(async () => {
      const placed = await placeGroupOrder(g.id, method.fulfillment, method.fulfillment === 'delivery' ? method.address.trim() : null, orderExtra(method, deal));
      setDeal(null);
      setScannedTable(null);
      setMethod(emptyMethod);
      reloadOrders();
      router.push(routes.order(placed.code));
    }, (e) => (/group_/.test(String(e)) ? cafeError(e) : orderErrorMessage(e)));
  };

  const isHost = !!group && group.host_id === userId;
  const hostName = group?.members.find((m) => m.user_id === group.host_id)?.name ?? 'tuan rumah';
  const amounts = group ? amountsByMember(group) : {};
  // Sebelum dipesan, potongan dan tip hanya diketahui tuan rumah; anggota melihat harga menu apa adanya.
  const share_ = group ? splitBill(group.order ? group.order.total : isHost ? bill.total : subtotal, amounts, group.host_id) : {};

  const join = async () => {
    setBusy(true);
    setCodeError(null);
    try {
      await joinGroup(code);
      setCode('');
      await load();
    } catch (e) {
      setCodeError(cafeError(e));
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const mine = profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || 'Kamu';
  const seats: Seat[] = group
    ? group.members.map((m) => ({ id: m.user_id, name: m.name, ready: group.items.some((i) => i.user_id === m.user_id) }))
    : [{ id: 'aku', name: translate(mine), ready: true }, { id: 'teman1', name: translate('Teman'), ready: false }, { id: 'teman2', name: translate('Teman'), ready: false }];
  const inCart = cart.reduce((n, i) => n + i.quantity, 0);
  const waiting = !!user && loading && !group;

  const wall = waiting ? (
    <View accessible accessibilityLabel={translate('Memuat patungan')} accessibilityLiveRegion="polite">
      <Skeleton style={{ width: '82%', height: 28 }} />
      <Skeleton style={{ height: 38, marginTop: 8 }} />
      <Skeleton style={[styles.wide, { height: 56 }]} />
      <View style={styles.cupsWait}>{[0, 1, 2].map((i) => <Skeleton key={i} style={{ width: 66, height: 56 }} />)}</View>
    </View>
  ) : (
    <>
      {!group ? (
        <WallText title="Pesan bareng, bayarnya dibagi" text={user ? 'Buat satu meja, kirim kodenya, dan tiap orang memilih minumannya sendiri.' : 'Masuk dulu supaya pesananmu tidak tertukar dengan teman.'}>
          {user ? (
            <Btn title="Buat patungan" style={styles.wide} busy={busy} disabled={!branch} onPress={() => branch && act(() => createGroup(branch.id))} />
          ) : (
            <Btn title="Masuk atau daftar" style={styles.wide} onPress={() => router.push('/login')} />
          )}
        </WallText>
      ) : group.order ? (
        <Rise index={0}>
          <WallText title={isHost ? 'Kamu bayar semuanya di kasir' : `Bayar ke ${hostName}`} text={isHost ? 'Bagianmu sendiri segini. Sisanya tagih ke temanmu.' : 'Bagianmu segini, sudah termasuk potongan dan tip.'}>
            <RollingNumber value={share_[userId ?? ''] ?? 0} format={formatRupiah} style={styles.big} />
            {isHost && <Btn title="Lacak pesanan" small bg={Fixed.field} style={styles.left} onPress={() => group.order && router.push(routes.order(group.order.code))} />}
          </WallText>
        </Rise>
      ) : (
        <PopIn on style={styles.tent}>
          <View style={styles.codeRow}>
            <Text style={styles.onCard}>Kode patungan</Text>
            <Text style={styles.onCard}>{`Ditutup jam ${clockWib(group.expires_at)}`}</Text>
          </View>
          <Text raw style={styles.code} selectable numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Kode patungan ${group.code.split('').join(' ')}`}>{group.code}</Text>
          <Btn title="Bagikan kode" icon="share-social-outline" style={{ marginRight: 4 }} onPress={() => share(group)} />
        </PopIn>
      )}
      <GroupTable seats={seats} />
    </>
  );

  return (
    <SubPage staged title="Patungan" wall={wall} wallStyle={{ paddingBottom: 0, borderBottomWidth: 0 }} onRefresh={user ? load : undefined}>
      {(error !== '' || groupFailed) && <View style={{ marginTop: 10 }}><Notice text={error || 'Patunganmu belum bisa dimuat. Kami coba lagi otomatis.'} /></View>}

      {group && !group.order && (
        <>
          <SheetTitle>{inCart ? `Ada ${inCart} item di keranjangmu` : 'Kamu mau minum apa?'}</SheetTitle>
          <Text style={styles.text}>{inCart ? 'Masukkan ke patungan supaya temanmu bisa melihatnya.' : 'Isi keranjang seperti biasa, lalu kembali ke sini.'}</Text>
          {inCart > 0 && <Btn title="Masukkan ke patungan" style={styles.wide} busy={busy} onPress={() => addCart(group)} />}
          <Btn title={inCart ? 'Tambah menu lain' : 'Pilih menu'} bg={inCart ? Senja.field : undefined} style={styles.wide} onPress={() => router.dismissTo(routes.menu)} />
        </>
      )}

      {group && (
        <>
          <SheetTitle>{group.order ? `Bon ${group.order.code}, ${statusLabel(group.order.status, group.order.fulfillment)}` : `Bon sementara, ${group.members.length} orang`}</SheetTitle>
          <GroupBill
            group={group}
            me={userId ?? ''}
            share={share_}
            menuOptions={menuOptions}
            busy={busy}
            adjusted={subtotal > 0 && (group.order ? group.order.discount > 0 || group.order.tip > 0 : isHost && bill.total !== subtotal)}
            canRemove={(i) => !group.order && (isHost || i.user_id === userId)}
            onRemove={(i) => act(() => removeGroupItem(i.id))}
          />
        </>
      )}

      {group && !group.order && (
        <>
          {isHost ? (
            <View style={{ marginTop: 10 }}>
              <CheckoutMethod value={method} onChange={setMethod} />
              {info && <VoucherPicker vouchers={vouchers} subtotal={subtotal} drinks={drinks} value={deal} onChange={setDeal} />}
              <BillCard bill={bill} />
              {group.items.length > 0 && <Notice text={reason ?? ''} />}
              <Btn title={group.items.length ? 'Pesan untuk semua' : 'Belum ada yang pilih menu'} style={{ marginTop: 16 }} busy={busy} disabled={reason !== null || group.items.length === 0} onPress={() => order(group)} />
              <Text style={[styles.text, { marginTop: 10 }]}>Stempel dan misi dari patungan masuk ke akunmu sebagai pemesan.</Text>
            </View>
          ) : (
            <Text style={[styles.text, { marginTop: 18 }]}>{`Kalau semua sudah pilih, ${hostName} yang menekan tombol pesan. Kamu dapat notifikasi begitu pesanannya masuk.`}</Text>
          )}
          <Btn title={isHost ? 'Bubarkan patungan' : 'Keluar dari patungan'} bg={Senja.pink} small style={{ alignSelf: 'flex-start', marginTop: 24 }} disabled={busy} onPress={() => leave(group, isHost)} />
        </>
      )}

      {group?.order && (
        <>
          <SheetTitle>Mau patungan lagi?</SheetTitle>
          <Btn title="Buat patungan" style={{ marginRight: 4 }} busy={busy} disabled={!branch} onPress={() => branch && act(() => createGroup(branch.id))} />
        </>
      )}
      {user && !waiting && (!group || group.order) && (
        <>
          <SheetTitle>Punya kode dari teman?</SheetTitle>
          <View style={{ marginTop: -16 }}>
            <AuthInput label="Kode patungan" value={code} onChangeText={(t) => { setCode(t.toUpperCase()); setCodeError(null); }} placeholder="6 huruf atau angka" autoCapitalize="characters" autoCorrect={false} maxLength={6} error={codeError} shake={shake} />
          </View>
          <Btn title="Gabung" bg={Senja.yellow} style={styles.wide} busy={busy} disabled={code.trim().length !== 6} onPress={join} />
        </>
      )}
      {!user && <Text style={[styles.text, { marginTop: 22 }]}>Satu orang yang memesan dan membayar di kasir. Bagian tiap orang dihitung otomatis, termasuk potongan dan tip.</Text>}
    </SubPage>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wide: { marginTop: 14, marginRight: 4 },
  left: { alignSelf: 'flex-start', marginTop: 10 },
  cupsWait: { flexDirection: 'row', gap: 14, marginTop: 20, paddingLeft: 7 },
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  big: { marginTop: 4, fontSize: 46, lineHeight: 54, fontWeight: '900', letterSpacing: -1.4, color: Fixed.ink },
  // Kartu berdiri di meja, tempat kodenya ditulis.
  tent: { padding: 14, borderRadius: 12, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  onCard: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.ink },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  code: { marginTop: 2, marginBottom: 8, fontSize: 52, lineHeight: 60, fontWeight: '900', letterSpacing: 4, textAlign: 'center', color: Fixed.ink },
});
