import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import Fold from '@/components/fold';
import ProductList from '@/components/product-list';
import Rise from '@/components/rise';
import { Text } from '@/components/text';
import { Btn, Chip, Chips, Field, Muted, Notice } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { usePalette, useStyles } from '@/context/theme';
import { Category, CATEGORY_LABEL, formatRupiah, Product } from '@/data/products';
import { confirmAction } from '@/lib/confirm';
import { findNameClash } from '@/lib/menu-name';
import { MENU_LIMITS, saveProduct, validateProduct } from '@/lib/menu-api';
import { PHOTO_ERROR, pickAndUploadImage } from '@/lib/profile-api';
import { normalPrice } from '@/lib/promo';

const EMOJIS = ['☕', '🧋', '🥤', '🍵', '🍫', '🥛', '🧊', '🫖', '🍮', '🥐'];
const EMPTY = { name: '', price: '', description: '', image: '', emoji: EMOJIS[0], category: 'kopi' as Category, kcal: '', tasting: '', allergens: '' };

// Isian yang sedang dikerjakan. Disimpan halamannya, jadi tidak hilang saat pindah tab sebentar. id null = menu baru.
export interface Draft { id: number | null; form: typeof EMPTY }
export const newDraft: Draft = { id: null, form: EMPTY };
export const draftOf = (p: Product): Draft => ({
  id: p.id,
  form: {
    name: p.name, price: String(normalPrice(p)), description: p.description, image: p.image, emoji: p.emoji ?? EMOJIS[0],
    category: p.category ?? 'kopi', kcal: p.kcal ? String(p.kcal) : '', tasting: p.tasting ?? '', allergens: p.allergens ?? '',
  },
});

interface MenuFormProps {
  draft: Draft;
  // Semua menu, termasuk yang disembunyikan: pembanding nama kembar.
  products: Product[];
  onChange: (form: Draft['form']) => void;
  onClose: () => void;
  onSaved: (message: string) => void;
}

// Baris menu pelanggan tampil di atas formulir dan ikut berubah saat diisi.
export default function MenuForm({ draft: { id, form }, products, onChange, onClose, onSaved }: MenuFormProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft['form']>) => {
    setError('');
    onChange({ ...form, ...patch });
  };
  const price = Number(form.price) || 0;
  const clash = findNameClash(form.name, id, products);
  const twin = clash && `${clash.product.name}, ${formatRupiah(normalPrice(clash.product))}${clash.product.hidden ? ', sedang disembunyikan' : ''}`;
  const preview: Product = {
    id: id ?? -1, name: form.name.trim() || 'Nama menu', description: form.description.trim() || 'Deskripsinya muncul di sini.', price,
    image: form.image, emoji: form.emoji, category: form.category, tasting: form.tasting.trim() || undefined,
  };

  const pickPhoto = async () => {
    if (!user) return;
    setUploading(true);
    setError('');
    const res = await pickAndUploadImage('menu', user.id, 'menu');
    setUploading(false);
    if (res.ok) set({ image: res.url });
    else if (res.reason !== 'cancelled') setError(PHOTO_ERROR[res.reason]);
  };

  const save = async () => {
    const input = { ...form, price, kcal: Number(form.kcal) || null };
    const invalid = validateProduct(input);
    if (invalid) return setError(invalid);
    if (clash?.kind === 'same') return setError(`Menu ini sudah ada: ${twin}. Ubah menu itu, atau pakai nama lain.`);
    if (clash && !(await confirmAction('Namanya mirip menu lain', `Sudah ada ${twin}. Tetap simpan ${form.name.trim()}?`, 'Tetap simpan'))) return;
    setSaving(true);
    setError('');
    const res = await saveProduct(id, input);
    setSaving(false);
    if (!res.ok) return setError(res.message);
    onSaved(`${form.name.trim()} ${id === null ? 'sudah muncul di menu pelanggan' : 'diperbarui'}.`);
  };

  return (
    <Rise index={0}>
      <Text style={styles.title} accessibilityRole="header">{id === null ? 'Menu baru' : 'Ubah menu'}</Text>
      <Muted>Begini tampilnya di menu pelanggan:</Muted>
      <Brutal style={styles.preview} innerStyle={styles.paper}>
        <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants"><ProductList products={[preview]} onAdd={() => {}} /></View>
      </Brutal>
      <Btn title={form.image ? 'Ganti foto' : 'Pilih foto'} icon="camera" small bg={Fixed.lilac} busy={uploading} style={styles.photo} onPress={pickPhoto} />

      <Field label="Nama menu" value={form.name} onChangeText={(name) => set({ name })} placeholder="Contoh: Kopi Pandan" maxLength={MENU_LIMITS.nameMax} />
      {clash && !error && <Notice text={clash.kind === 'same' ? `Sudah ada: ${twin}. Pakai nama lain.` : `Mirip dengan ${twin}. Pastikan bukan menu yang sama.`} />}
      <Field label="Harga" value={price ? formatRupiah(price) : ''} onChangeText={(t) => set({ price: t.replace(/\D/g, '').slice(0, 7) })} placeholder="Rp20.000" keyboardType="number-pad" hint={`Kelipatan ${formatRupiah(MENU_LIMITS.priceStep)}.`} />
      <Text style={styles.label}>Jenis</Text>
      <Chips>
        {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <Chip key={c} title={CATEGORY_LABEL[c]} selected={form.category === c} onPress={() => set({ category: c })} />)}
      </Chips>
      <Field label="Deskripsi" value={form.description} onChangeText={(description) => set({ description })} placeholder="Contoh: Kopi susu dengan sirup pandan." maxLength={MENU_LIMITS.descMax} multiline hint={`${form.description.length}/${MENU_LIMITS.descMax}`} />
      <Field label="Alergen (opsional)" value={form.allergens} onChangeText={(allergens) => set({ allergens })} placeholder="Contoh: susu, kacang" maxLength={MENU_LIMITS.allergensMax} hint="Dipakai untuk memperingatkan pelanggan yang alergi." />

      <Fold box title="Rasa, kalori, dan emoji" style={styles.fold}>
        <Field label="Rasa (opsional)" value={form.tasting} onChangeText={(tasting) => set({ tasting })} placeholder="Contoh: nutty, creamy" maxLength={MENU_LIMITS.tastingMax} />
        <Field label="Kalori (opsional)" value={form.kcal} onChangeText={(t) => set({ kcal: t.replace(/\D/g, '').slice(0, 4) })} placeholder="Contoh: 180" keyboardType="number-pad" />
        <Text style={styles.label}>Emoji</Text>
        <Muted style={{ marginBottom: 8 }}>Dipakai kalau menunya tidak punya foto.</Muted>
        <View style={styles.emojis}>
          {EMOJIS.map((e) => (
            <Brutal key={e} bg={form.emoji === e ? Fixed.lilac : Senja.field} radius={10} offset={2} innerStyle={styles.emoji} label={`Emoji ${e}${form.emoji === e ? ', dipilih' : ''}`} onPress={() => set({ emoji: e })}>
              <Bump on={form.emoji === e}><Text raw style={styles.emojiText}>{e}</Text></Bump>
            </Brutal>
          ))}
        </View>
      </Fold>

      <View style={styles.actions}>
        <Notice text={error} />
        <Btn title={id === null ? 'Tambahkan ke menu' : 'Simpan perubahan'} busy={saving} disabled={uploading} onPress={save} />
        <Btn title={id === null ? 'Batal menambah' : 'Batal mengubah'} bg={Senja.field} disabled={saving} style={{ marginTop: 12 }} onPress={onClose} />
      </View>
    </Rise>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  title: { fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  preview: { marginTop: 10 },
  paper: { paddingHorizontal: 12, paddingVertical: 2 },
  photo: { alignSelf: 'flex-start', marginTop: 12 },
  label: { marginTop: 16, marginBottom: 8, fontSize: 14, fontWeight: '900', color: Senja.ink },
  fold: { marginTop: 20 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emoji: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 22 },
  actions: { marginTop: 22 },
});
