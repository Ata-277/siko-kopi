import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import { useKindColor } from '@/components/menu-tabs';
import ProductImage from '@/components/product-image';
import Rise from '@/components/rise';
import { Text } from '@/components/text';
import { Muted, Notice } from '@/components/ui';
import { fadeIn, layoutShift } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { CATEGORY_LABEL, formatRupiah, Product } from '@/data/products';
import { useWanted } from '@/hooks/use-wanted';
import { setProductFlags } from '@/lib/menu-api';
import { byKind } from '@/lib/menu-filter';
import { normalPrice } from '@/lib/promo';

// Khusus owner: barisnya dibuka untuk mengubah isinya, matanya untuk menyembunyikan dari pelanggan.
export default function Catalog({ products, query, onEdit, onChanged }: { products: Product[]; query: string; onEdit: (p: Product) => void; onChanged: () => void }) {
  const styles = useStyles(makeStyles);
  const kindColor = useKindColor();
  const list = products.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <View>
      {byKind(list).map(({ kind, items }, i) => (
        <Rise key={kind ?? 'lain'} index={i}>
          <Text style={[styles.kind, { color: kindColor(kind ?? 'semua') }]} accessibilityRole="header">{kind ? CATEGORY_LABEL[kind] : 'Lainnya'}</Text>
          <Brutal style={styles.sheet} innerStyle={styles.rows}>
            {items.map((p, j) => (
              <Animated.View key={p.id} layout={layoutShift} entering={fadeIn} style={j > 0 && styles.divider}><CatalogRow product={p} onEdit={() => onEdit(p)} onChanged={onChanged} /></Animated.View>
            ))}
          </Brutal>
        </Rise>
      ))}
      {list.length === 0 && <Muted style={{ marginTop: 14 }}>{`Tidak ada menu "${query.trim()}".`}</Muted>}
    </View>
  );
}

function CatalogRow({ product: p, onEdit, onChanged }: { product: Product; onEdit: () => void; onChanged: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const kindColor = useKindColor();
  const { shown: hidden, busy, error, run } = useWanted(!!p.hidden, p);
  const toggle = async () => {
    const ok = await run(async () => {
      const res = await setProductFlags(p.id, !p.switchedOff, !hidden);
      if (!res.ok) return res.message;
    }, !hidden);
    if (ok) onChanged();
  };
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Ubah ${p.name}, ${formatRupiah(normalPrice(p))}`} style={({ pressed }) => [styles.open, pressed && { opacity: 0.7 }]}>
          <View style={hidden && { opacity: 0.45 }}><ProductImage product={p} style={[styles.photo, { borderColor: kindColor(p.category ?? 'semua') }]} /></View>
          <View style={{ flex: 1 }}>
            <Text raw style={[styles.name, hidden && { color: Senja.inkSoft }]}>{p.name}</Text>
            <Muted raw>{formatRupiah(normalPrice(p))}</Muted>
            {hidden ? <Text style={styles.hidden}>Disembunyikan</Text> : p.available === false ? <Text style={styles.hidden}>Habis</Text> : null}
          </View>
          <Ionicons name="pencil" size={18} color={Senja.ink} />
        </Pressable>
        <Brutal bg={hidden ? Senja.field : Fixed.lilac} radius={10} offset={3} innerStyle={styles.eye} label={`${hidden ? 'Tampilkan' : 'Sembunyikan'} ${p.name}`} disabled={busy} onPress={toggle}>
          <Bump on={hidden}><Ionicons name={hidden ? 'eye-off' : 'eye'} size={21} color={hidden ? Senja.ink : Fixed.ink} /></Bump>
        </Brutal>
      </View>
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  kind: { marginTop: 18, marginBottom: 10, fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3 },
  sheet: { marginBottom: 4 },
  rows: { paddingHorizontal: 12 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  row: { paddingVertical: 11 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  photo: { width: 54, height: 54, borderRadius: 9, borderWidth: 2 },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  hidden: { fontSize: 13, lineHeight: 18, fontWeight: '900', color: Senja.title },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
