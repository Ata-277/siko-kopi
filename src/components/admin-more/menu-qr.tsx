import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { KEY } from '@/components/admin-more/keys';
import StickerWall from '@/components/admin-more/sticker-wall';
import Brutal from '@/components/brutal';
import { useKindColor } from '@/components/menu-tabs';
import ProductImage from '@/components/product-image';
import SearchField from '@/components/search-field';
import Skeleton from '@/components/skeleton';
import { Text } from '@/components/text';
import { Btn, Muted, Notice, Screen } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useProducts } from '@/context/products-context';
import { usePalette, useStyles } from '@/context/theme';
import { CATEGORY_LABEL, Product } from '@/data/products';
import { byKind } from '@/lib/menu-filter';
import { menuQr } from '@/lib/qr';

const TITLE = 'QR menu';

// Kartu QR untuk tiap menu di database. Yang disembunyikan dari pelanggan tidak ikut, karena QR-nya tidak akan membuka apa-apa.
export default function AdminMenuQr() {
  const styles = useStyles(makeStyles);
  const kindColor = useKindColor();
  const { products, live, loading, reload } = useProducts();
  const [picked, setPicked] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  // Menu cadangan nomornya beda dengan database: QR-nya akan salah buka, jadi jangan sampai tercetak.
  if (!live) {
    return (
      <Screen title={TITLE}>
        {loading ? (
          <View accessible accessibilityLabel="Memuat menu" accessibilityLiveRegion="polite">
            <Skeleton style={{ height: 330 }} />
            {[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 64, marginTop: 12 }} />)}
          </View>
        ) : (
          <>
            <Notice text="Menu dari database belum terbaca, jadi QR-nya belum bisa dibuat." />
            <Btn title="Coba lagi" icon="refresh" onPress={reload} />
          </>
        )}
      </Screen>
    );
  }

  // null = kartu pertama, yang membuka seluruh daftar menu.
  const cards: (Product | null)[] = [null, ...byKind(products).flatMap((g) => g.items)];
  const at = Math.max(0, cards.findIndex((p) => p?.id === picked));
  const card = cards[at];
  const name = card?.name ?? 'Semua menu';
  const show = (p: Product | null) => setPicked(p?.id ?? null);
  const word = query.trim().toLowerCase();
  const groups = byKind(products.filter((p) => p.name.toLowerCase().includes(word)));
  return (
    <Screen staged title={TITLE} page={String(picked)} onRefresh={async () => reload()}>
      <StickerWall
        value={menuQr(card?.id ?? null)}
        color={KEY.menu}
        what="Kartu"
        place={`Kartu ${at + 1} dari ${cards.length}`}
        onPrev={at > 0 ? () => show(cards[at - 1]) : undefined}
        onNext={at < cards.length - 1 ? () => show(cards[at + 1]) : undefined}>
        <View style={styles.plate}>
          <Picture product={card} style={styles.picture} />
          <Text raw style={[styles.word, name.length > 22 && { fontSize: 18, lineHeight: 22 }, name.length > 36 && { fontSize: 16, lineHeight: 19 }]} maxFontSizeMultiplier={1}>{name}</Text>
        </View>
      </StickerWall>
      <Text style={styles.how}>Screenshot kartunya, cetak, lalu taruh di meja atau etalase. Begitu di-scan dari aplikasi, menunya langsung terbuka. Kalau harganya berubah, nggak perlu cetak ulang.</Text>
      <View style={styles.search}><SearchField value={query} onChange={setQuery} placeholder="Cari menu" /></View>
      {!word && <Brutal style={styles.sheet}><Row product={null} on={!card} onPress={() => show(null)} /></Brutal>}
      {groups.map(({ kind, items }) => (
        <View key={kind ?? 'lain'}>
          <Text style={[styles.kind, { color: kindColor(kind ?? 'semua') }]} accessibilityRole="header">{kind ? CATEGORY_LABEL[kind] : 'Lainnya'}</Text>
          <Brutal>
            {items.map((p, i) => <View key={p.id} style={i > 0 && styles.divider}><Row product={p} on={p.id === card?.id} onPress={() => show(p)} /></View>)}
          </Brutal>
        </View>
      ))}
      {groups.length === 0 && <Muted style={{ marginTop: 16 }}>{word ? `Tidak ada menu "${query.trim()}".` : 'Belum ada menu yang tampil ke pelanggan.'}</Muted>}
    </Screen>
  );
}

function Row({ product: p, on, onPress }: { product: Product | null; on: boolean; onPress: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const ink = on ? Fixed.ink : Senja.ink;
  const name = p?.name ?? 'Semua menu';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Tampilkan QR ${name}`} accessibilityState={{ selected: on }} style={({ pressed }) => [styles.row, on && { backgroundColor: KEY.menu }, pressed && { opacity: 0.7 }]}>
      <Picture product={p} style={[styles.photo, { borderColor: ink }]} />
      <View style={{ flex: 1 }}>
        <Text raw style={[styles.name, { color: ink }]}>{name}</Text>
        {p?.available === false && <Text style={[styles.note, { color: ink }]}>Habis</Text>}
      </View>
      <Ionicons name={on ? 'checkmark-circle' : 'qr-code-outline'} size={22} color={ink} />
    </Pressable>
  );
}

function Picture({ product, style }: { product: Product | null; style: object }) {
  const styles = useStyles(makeStyles);
  if (product) return <ProductImage key={product.id} product={product} style={style} />;
  return <View style={[style, styles.all]}><Ionicons name="cafe" size={26} color={Fixed.ink} /></View>;
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  plate: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  picture: { width: 56, height: 56, borderRadius: 10, borderWidth: 3, borderColor: Fixed.ink },
  word: { flex: 1, fontSize: 22, lineHeight: 26, fontWeight: '900', letterSpacing: -0.4, color: Fixed.ink },
  all: { alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.orange },
  how: { marginTop: 14, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  search: { marginTop: 18 },
  sheet: { marginTop: 16 },
  kind: { marginTop: 20, marginBottom: 10, fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 9, paddingHorizontal: 12 },
  photo: { width: 46, height: 46, borderRadius: 9, borderWidth: 2 },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '900' },
  note: { fontSize: 13, lineHeight: 18, fontWeight: '800' },
});
