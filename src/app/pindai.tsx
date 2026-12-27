import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { SwapText } from '@/components/auth-form';
import ProductImage from '@/components/product-image';
import LeaveTable from '@/components/leave-table';
import QrScanner from '@/components/qr-scanner';
import SubPage from '@/components/sub-page';
import TablePicker from '@/components/table-picker';
import { Text } from '@/components/text';
import { Btn, SheetTitle } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { usePalette, useStyles } from '@/context/theme';
import { Product } from '@/data/products';
import { useTableStatus } from '@/hooks/use-table-status';
import { tableName, tableWord } from '@/lib/cafe-map';
import { menuFromQr, tableFromQr } from '@/lib/qr';
import { routes } from '@/lib/routes';
import { setScannedTable } from '@/lib/table-session';
import { takeTable } from '@/lib/tables-api';

// Nomornya sempat terbaca dulu di stiker, baru pindah halaman.
const SHOW_MS = 1100;
const WRONG_MS = 4000;

// menu null = QR yang membuka seluruh daftar menu.
type Found = { table: string } | { menu: Product | null };
type Trouble = 'bukan' | 'hilang' | 'belum';

// Scan stiker QR di meja: nomor mejanya terisi sendiri di Keranjang. Scan kartu QR menu: halaman menunya terbuka.
export default function ScanTableScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { back } = useLocalSearchParams<{ back?: string }>();
  const { totalItems } = useCart();
  const { products, live, loading, reload } = useProducts();
  const [found, setFound] = useState<Found | null>(null);
  const [wrong, setWrong] = useState<{ why: Trouble } | null>(null);
  const { branch } = useCafe();
  const userId = useAuth().user?.id;
  const { tables, reload: reloadTables } = useTableStatus();
  // Meja yang sedang ditanyakan ke database, lalu alasannya kalau ditolak.
  const [asking, setAsking] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ table: string; text: string } | null>(null);
  // Bertambah = kamera mulai membaca lagi dari awal.
  const [round, setRound] = useState(0);
  const retried = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!wrong) return;
    const hide = setTimeout(() => setWrong(null), WRONG_MS);
    return () => clearTimeout(hide);
  }, [wrong]);

  const go = (table: string) => {
    setScannedTable(table);
    if (back && router.canGoBack()) router.back();
    else if (totalItems > 0) router.replace(routes.cart);
    else router.dismissTo(routes.menu);
  };
  const take = async (table: string) => {
    if (asking || found) return;
    setWrong(null);
    setRefused(null);
    setAsking(table);
    const got = await takeTable(branch?.id, !!userId, table);
    setAsking(null);
    if ('error' in got) {
      setRefused({ table, text: got.error });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      reloadTables();
      return;
    }
    accept({ table: got.code }, () => go(got.code));
  };
  // Dari checkout: denah menggantikan layar ini, jadi selesai memilih langsung kembali ke checkout.
  const openMap = () => (back ? router.replace(routes.cafeMapBack) : router.push(routes.cafeMap));
  const again = () => {
    setRefused(null);
    setRound((n) => n + 1);
  };
  const refuse = (why: Trouble) => {
    setWrong({ why });
    return false;
  };
  const accept = (what: Found, next: () => void) => {
    setWrong(null);
    setFound(what);
    timer.current = setTimeout(next, SHOW_MS);
    return true;
  };
  const onScan = (text: string) => {
    const table = tableFromQr(text);
    if (table) {
      take(table.toUpperCase());
      return true;
    }
    const id = menuFromQr(text);
    if (id === null) return refuse('bukan');
    if (id === 'semua') return accept({ menu: null }, () => router.dismissTo(routes.menu));
    // Menu cadangan nomornya beda dengan database: tanpa database, QR ini bisa membuka menu yang salah.
    if (!live) {
      if (!loading) reload();
      return refuse('belum');
    }
    const menu = products.find((p) => p.id === id);
    if (menu) return accept({ menu }, () => router.replace(routes.product(id)));
    // Bisa jadi menunya baru ditambah: muat ulang sekali, lalu kamera membaca kodenya lagi.
    if (!retried.current) reload();
    retried.current = true;
    return refuse('hilang');
  };

  const table = found && 'table' in found ? found.table : null;
  const menu = found && 'menu' in found ? found.menu : undefined;
  const mine = tables?.find((s) => s.mine);
  const free = tables?.filter((s) => s.state === 'free' && !s.is_room).slice(0, 4).map((s) => tableName(s.code).replace('Meja ', '')) ?? [];
  const status = refused
    ? { title: `${tableName(refused.table)} belum bisa dipakai`, text: refused.text }
    : asking
    ? { title: `Mengecek ${tableWord(asking)}`, text: 'Sebentar, ya.' }
    : table
    ? { title: `Kamu di meja ${tableName(table).replace('Meja ', '')}`, text: back ? 'Kembali ke pesananmu.' : totalItems > 0 ? 'Lanjut ke keranjang.' : 'Sekarang pilih minumannya.' }
    : menu
      ? { title: `Membuka ${menu.name}`, text: menu.available === false ? 'Lagi habis, tapi kamu bisa lihat detailnya.' : 'Cek detailnya, lalu masukin keranjang.' }
      : menu === null
        ? { title: 'Membuka daftar menu', text: 'Tinggal pilih yang kamu mau.' }
        : wrong
          ? TROUBLE[wrong.why]
          : back
            ? { title: 'Arahkan ke stiker di mejamu', text: 'Nomor mejanya terisi sendiri dan pesananmu diantar ke sana.' }
            : { title: 'Arahkan ke QR di meja atau menu', text: 'QR meja mengisi nomor mejamu. QR menu membuka halaman menunya.' };

  const wall = (
    // Bentuknya sama dengan stiker di meja: kode QR di atas, nomor meja di bawahnya.
    <View style={styles.sticker}>
      <QrScanner key={round} onScan={onScan} height={214} />
      {menu !== undefined ? (
        <Landing on style={styles.card}>
          {menu && <ProductImage product={menu} style={styles.photo} />}
          {menu ? <Text raw style={styles.menuName} numberOfLines={2}>{menu.name}</Text> : <Text style={styles.word}>Semua menu</Text>}
        </Landing>
      ) : (
        <View style={styles.plate}>
          <Text style={styles.word}>Meja</Text>
          <View style={styles.slot}><TableNumber key={table ? 'scan' : 'ketik'} text={table ?? asking ?? refused?.table ?? ''} landing={!!table} /></View>
        </View>
      )}
    </View>
  );

  return (
    <SubPage staged title={back ? 'Scan meja' : 'Scan QR'} wall={wall}>
      <View style={styles.status} accessibilityLiveRegion="polite" accessibilityRole={wrong || refused ? 'alert' : undefined}>
        <SwapText text={status.title} style={styles.title} />
        <SwapText text={status.text} style={styles.text} />
      </View>
      {refused && (
        <View style={styles.refused}>
          {free.length > 0 && <Text style={styles.free}>{`Yang kosong: ${free.join(', ')}`}</Text>}
          <Btn title="Scan meja lain" icon="qr-code" onPress={again} />
          <Btn title="Lihat denah" icon="map" bg={Senja.field} onPress={openMap} />
        </View>
      )}
      {mine && !refused && !found && !asking && (
        <View style={styles.mine}>
          <Text style={styles.mineTitle}>{`Kamu masih di ${tableWord(mine.code)}`}</Text>
          <LeaveTable code={mine.code} onDone={reloadTables} />
        </View>
      )}
      <SheetTitle>Atau pilih mejanya</SheetTitle>
      <TablePicker tables={tables} value={table ?? asking ?? mine?.code ?? ''} onPick={take} onMap={openMap} />
    </SubPage>
  );
}

// Hasil scan mendarat seperti dicap.
function Landing({ on, style: box, children }: { on: boolean; style?: object; children: React.ReactNode }) {
  const scale = useSharedValue(on ? 1.7 : 1);
  useEffect(() => {
    scale.value = withSpring(1, Motion.springSoft);
  }, [scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={[box, style]}>{children}</Animated.View>;
}

function TableNumber({ text, landing }: { text: string; landing: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <Landing on={landing}>
      <Text raw style={[styles.number, text.length > 4 && { fontSize: 26 }]} numberOfLines={1}>{text}</Text>
    </Landing>
  );
}

const TROUBLE: Record<Trouble, { title: string; text: string }> = {
  bukan: { title: 'Itu bukan QR meja atau menu', text: 'Cari stiker Siko Kopi di meja atau di kartu menunya.' },
  hilang: { title: 'Menu ini nggak ketemu', text: 'Mungkin sudah nggak dijual. Pilih yang lain dari halaman Menu.' },
  belum: { title: 'Menunya belum termuat', text: 'Cek internetmu, lalu scan lagi.' },
};

const makeStyles = (Senja: Palette) => StyleSheet.create({
  sticker: { alignSelf: 'center', width: '100%', maxWidth: 300, padding: 10, borderRadius: 14, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  plate: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, paddingTop: 8 },
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52, paddingTop: 8 },
  photo: { width: 44, height: 44, borderRadius: 9, borderWidth: 2, borderColor: Fixed.ink },
  menuName: { flexShrink: 1, fontSize: 19, lineHeight: 22, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  word: { fontSize: 28, lineHeight: 40, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  slot: { minWidth: 96, height: 44, alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 3, borderStyle: 'dashed', borderColor: Fixed.ink },
  number: { fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  refused: { gap: 12, marginRight: 4, marginBottom: 4 },
  free: { fontSize: 15, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  mine: { padding: 14, marginBottom: 4, borderRadius: 12, borderWidth: 3, borderColor: Senja.ink },
  mineTitle: { fontSize: 17, lineHeight: 23, fontWeight: '900', color: Senja.ink },
  status: { minHeight: 84, paddingTop: 20 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  text: { marginTop: 2, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
});
