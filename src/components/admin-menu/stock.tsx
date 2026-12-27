import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import { useKindColor } from '@/components/menu-tabs';
import ProductImage from '@/components/product-image';
import Rise from '@/components/rise';
import { SwitchTrack } from '@/components/switch-row';
import { Text, TextInput } from '@/components/text';
import { Btn, Chip, Chips, Muted, Notice } from '@/components/ui';
import { fadeIn, fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { CATEGORY_LABEL, Product } from '@/data/products';
import { useWanted } from '@/hooks/use-wanted';
import { setStock } from '@/lib/admin-api';
import { setProductFlags } from '@/lib/menu-api';
import { byKind, stockLevel, StockLevel } from '@/lib/menu-filter';

const MAX_LEFT = 9999;
const FILTERS: { key: StockLevel | 'semua'; label: string }[] = [
  { key: 'semua', label: 'Semua' }, { key: 'habis', label: 'Habis' }, { key: 'menipis', label: 'Menipis' },
];

// Saklar yang dipakai di tengah jam sibuk: menu yang habis dan kuotanya. query = isi kolom cari di atas halaman.
export default function StockBoard({ products, query, onChanged }: { products: Product[]; query: string; onChanged: () => void }) {
  const styles = useStyles(makeStyles);
  const kindColor = useKindColor();
  const [filter, setFilter] = useState<StockLevel | 'semua'>('semua');
  const q = query.trim().toLowerCase();
  const found = products.filter((p) => p.name.toLowerCase().includes(q));
  const count = (key: StockLevel | 'semua') => (key === 'semua' ? found.length : found.filter((p) => stockLevel(p) === key).length);
  const list = filter === 'semua' ? found : found.filter((p) => stockLevel(p) === filter);
  return (
    <View>
      <Chips style={styles.filters}>
        {FILTERS.map((f) => <Chip key={f.key} title={`${f.label} ${count(f.key)}`} selected={filter === f.key} onPress={() => setFilter(f.key)} />)}
      </Chips>
      {byKind(list).map(({ kind, items }, i) => (
        <Rise key={kind ?? 'lain'} index={i}>
          <Text style={[styles.kind, { color: kindColor(kind ?? 'semua') }]} accessibilityRole="header">{kind ? CATEGORY_LABEL[kind] : 'Lainnya'}</Text>
          <Brutal style={styles.sheet} innerStyle={styles.rows}>
            {items.map((p, j) => (
              <Animated.View key={p.id} layout={layoutShift} entering={fadeIn} exiting={fadeOut} style={j > 0 && styles.divider}>
                <StockRow product={p} onChanged={onChanged} />
              </Animated.View>
            ))}
          </Brutal>
        </Rise>
      ))}
      {list.length === 0 && (
        <Brutal style={{ marginTop: 14 }} innerStyle={styles.empty}>
          <Text style={styles.emptyText}>{q ? `Tidak ada menu "${query.trim()}"${filter === 'semua' ? '' : ' di sini'}.` : filter === 'habis' ? 'Tidak ada yang habis.' : 'Tidak ada yang menipis.'}</Text>
          {filter !== 'semua' && <Btn title="Lihat semua menu" small bg={STAGE.done} style={{ marginTop: 12 }} onPress={() => setFilter('semua')} />}
        </Brutal>
      )}
    </View>
  );
}

function StockRow({ product: p, onChanged }: { product: Product; onChanged: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { shown: on, busy, error, run } = useWanted(p.available !== false, p);
  const [open, setOpen] = useState(false);

  const toggle = async () => {
    const ok = await run(async () => {
      // Dinyalakan lagi saat kuotanya nol berarti stoknya sudah ditambah: lepas batasnya.
      if (!on && p.stockLeft === 0) await setStock(p.id, null);
      if (on || p.switchedOff) {
        const res = await setProductFlags(p.id, !on, !!p.hidden);
        if (!res.ok) return res.message;
      }
    }, !on);
    if (ok) onChanged();
  };
  const saveQuota = async (left: number | null) => {
    setOpen(false);
    if (await run(() => setStock(p.id, left))) onChanged();
  };

  const low = stockLevel(p) === 'menipis';
  const left = p.stockLeft;
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <TapedPhoto product={p} out={!on} />
        <View style={{ flex: 1 }}>
          <Text raw style={styles.name}>{p.name}</Text>
          {p.hidden && <Muted>Disembunyikan dari pelanggan</Muted>}
          <Pressable onPress={() => setOpen(!open)} disabled={busy} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Kuota ${p.name}, ${left === undefined ? 'tanpa batas' : `sisa ${left}`}`} aria-expanded={open} style={({ pressed }) => [styles.quota, low && styles.quotaLow, pressed && { opacity: 0.7 }]}>
            <Bump on={left ?? -1}><Text style={[styles.quotaText, low && { color: Fixed.ink }]}>{left === undefined ? 'Atur kuota' : `Sisa ${left}`}</Text></Bump>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={low ? Fixed.ink : Senja.ink} />
          </Pressable>
        </View>
        <Pressable onPress={toggle} disabled={busy} hitSlop={10} accessibilityRole="switch" accessibilityLabel={`${p.name}, ${on ? 'tersedia' : 'habis'}`} aria-checked={on} aria-busy={busy} style={({ pressed }) => pressed && { opacity: 0.75 }}>
          <SwitchTrack value={on} />
        </Pressable>
      </View>
      <Reveal open={open}><QuotaPanel name={p.name} left={left} onSave={saveQuota} /></Reveal>
      <Notice text={error} />
    </View>
  );
}

// Menu yang habis ditempeli kertas HABIS, seperti di papan menu kafe. Dinyalakan lagi = kertasnya dilepas.
function TapedPhoto({ product, out }: { product: Product; out: boolean }) {
  const styles = useStyles(makeStyles);
  const kindColor = useKindColor();
  const stick = useSharedValue(out ? 1 : 0);
  useEffect(() => {
    stick.value = out ? withSpring(1, Motion.springSoft) : withTiming(0, { duration: Motion.duration.fast, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [out, stick]);
  const photo = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, stick.value) * 0.55 }));
  const tape = useAnimatedStyle(() => ({ opacity: Math.min(1, stick.value * 2.5), transform: [{ rotate: `${-12 - (1 - stick.value) * 14}deg` }, { scale: 1.6 - stick.value * 0.6 }] }));
  return (
    <View aria-hidden>
      <Animated.View style={photo}><ProductImage product={product} style={[styles.photo, { borderColor: kindColor(product.category ?? 'semua') }]} /></Animated.View>
      <Animated.View style={[styles.tape, tape]} pointerEvents="none"><Text style={styles.tapeText} maxFontSizeMultiplier={1}>HABIS</Text></Animated.View>
    </View>
  );
}

function QuotaPanel({ name, left, onSave }: { name: string; left?: number; onSave: (left: number | null) => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [text, setText] = useState(left === undefined ? '' : String(left));
  const add = (by: number) => setText(String(Math.min(MAX_LEFT, Math.max(0, Number(text) + by))));
  return (
    <View style={styles.panel}>
      <View style={styles.steps}>
        <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={styles.step} label={`Kurangi sisa ${name}`} onPress={() => add(-1)}><Ionicons name="remove" size={20} color={Senja.ink} /></Brutal>
        <TextInput
          value={text}
          onChangeText={(t) => setText(t.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={Senja.inkSoft}
          style={styles.input}
          accessibilityLabel={`Sisa stok ${name}`}
          selectTextOnFocus
        />
        <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={styles.step} label={`Tambah sisa ${name}`} onPress={() => add(1)}><Ionicons name="add" size={20} color={Senja.ink} /></Brutal>
        <Brutal bg={Senja.field} radius={10} offset={3} innerStyle={[styles.step, styles.stepTen]} label={`Tambah 10 sisa ${name}`} onPress={() => add(10)}><Text style={styles.stepText}>+10</Text></Brutal>
      </View>
      <Muted>Berkurang tiap ada pesanan, dan tidak terisi sendiri besoknya.</Muted>
      <View style={styles.save}>
        <Btn title="Simpan" label={`Simpan sisa ${name}`} small disabled={text === ''} style={{ flex: 1 }} onPress={() => onSave(Number(text))} />
        {left !== undefined && <Btn title="Tanpa batas" small bg={Senja.field} onPress={() => onSave(null)} />}
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  filters: { marginBottom: 4 },
  kind: { marginTop: 18, marginBottom: 10, fontSize: 20, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3 },
  sheet: { marginBottom: 4 },
  rows: { paddingHorizontal: 12 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  row: { paddingVertical: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  photo: { width: 62, height: 62, borderRadius: 10, borderWidth: 2 },
  tape: { position: 'absolute', left: -5, right: -5, top: 20, height: 23, alignItems: 'center', justifyContent: 'center', borderRadius: 3, borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.pink },
  tapeText: { fontSize: 13, lineHeight: 17, fontWeight: '900', letterSpacing: 0.6, color: Fixed.ink },
  name: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  quota: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, marginTop: 5, marginLeft: -1, paddingLeft: 9, paddingRight: 7, borderRadius: 7, borderWidth: 2, borderColor: Senja.faint },
  quotaLow: { borderColor: Senja.ink, backgroundColor: Fixed.orange },
  quotaText: { fontSize: 13, lineHeight: 17, fontWeight: '800', color: Senja.ink },
  panel: { gap: 10, paddingTop: 14, paddingBottom: 4 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepTen: { width: 54 },
  stepText: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.field, textAlign: 'center', fontSize: 20, fontWeight: '900', color: Senja.ink },
  save: { flexDirection: 'row', gap: 10 },
  empty: { padding: 16 },
  emptyText: { fontSize: 15, lineHeight: 21, fontWeight: '800', color: Senja.ink },
});
