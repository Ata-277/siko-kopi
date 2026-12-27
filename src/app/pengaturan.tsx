import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AuthInput, AuthTabs } from '@/components/auth-form';
import Bump from '@/components/bump';
import CupLabel from '@/components/cup-label';
import Fold from '@/components/fold';
import NameCup from '@/components/name-cup';
import PickGrid from '@/components/pick-grid';
import Skeleton from '@/components/skeleton';
import SubPage from '@/components/sub-page';
import SwitchRow from '@/components/switch-row';
import { Text } from '@/components/text';
import { Btn, Field, Notice, SheetTitle } from '@/components/ui';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { usePreferences } from '@/context/preferences-context';
import { useProducts } from '@/context/products-context';
import { formatRupiah } from '@/data/products';
import { useDayPhase } from '@/hooks/use-day-phase';
import { cafeError, deleteMyAccount, fetchPromoNotif, setPromoNotif } from '@/lib/cafe-api';
import { confirmAction } from '@/lib/confirm';
import { isFinal } from '@/lib/order-workflow';
import { unregisterPushToken } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

const CONFIRM_WORD = 'HAPUS';

export default function SettingsScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const dark = useThemeMode() === 'dark';
  const phase = useDayPhase();
  const { user, profile } = useAuth();
  const { menuOptions, loading: menuLoading } = useProducts();
  const { orders, clearCart } = useCart();
  const { sugar, milk, allergy, addresses, theme, language, update, clearAll } = usePreferences();
  const [promo, setPromo] = useState(true);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [promoError, setPromoError] = useState('');
  const userId = user?.id;

  useFocusEffect(
    useCallback(() => {
      if (userId) fetchPromoNotif(userId).then(setPromo);
    }, [userId]),
  );

  const togglePromo = async (on: boolean) => {
    if (!userId) return;
    setPromo(on);
    setPromoError('');
    try {
      await setPromoNotif(userId, on);
    } catch (e) {
      setPromo(!on);
      setPromoError(cafeError(e));
    }
  };

  const remove = async () => {
    if (!userId) return;
    // Dicek sebelum apa pun dihapus; server mengecek ulang.
    if (orders.some((o) => !isFinal(o.status))) return setError('Masih ada pesanan aktif. Batalkan atau tunggu selesai dulu.');
    if (!(await confirmAction('Hapus akun selamanya?', 'Voucher, stempel, ulasan, dan profilmu hilang dan tidak bisa dikembalikan.', 'Hapus akun'))) return;
    setBusy(true);
    setError('');
    try {
      // Semua foto ada di Storage, jadi dihapus lewat Storage selagi akunnya masih ada.
      for (const bucket of ['avatars', 'ulasan', 'laporan']) {
        const { data: files } = await supabase.storage.from(bucket).list(userId);
        if (files?.length) await supabase.storage.from(bucket).remove(files.map((f) => `${userId}/${f.name}`));
      }
      await unregisterPushToken().catch(() => {});
      await deleteMyAccount();
      clearAll();
      clearCart();
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      setError(cafeError(e));
      setBusy(false);
    }
  };

  const choices = (key: 'gula' | 'susu') => menuOptions.filter((o) => o.group_key === key);
  const picked = (key: 'gula' | 'susu', value: string | null) => choices(key).find((o) => o.key === value) ?? choices(key).find((o) => o.is_default) ?? null;
  const taste = { gula: picked('gula', sugar), susu: picked('susu', milk) };
  // Susu bawaan namanya sudah "Susu segar"; yang lain cuma jenisnya, misalnya "Oat".
  const label = [
    ...(taste.gula ? [`Gula ${taste.gula.label.toLowerCase()}`] : []),
    ...(taste.susu ? [/^susu /i.test(taste.susu.label) ? taste.susu.label : `Susu ${taste.susu.label}`] : []),
    ...(allergy.trim() ? [`Alergi: ${allergy.trim()}`] : []),
  ];
  const grid = (key: 'gula' | 'susu', columns: number, onPick: (k: string | null) => void) => (
    <PickGrid
      columns={columns}
      value={taste[key]?.key ?? null}
      onPick={(k) => onPick(choices(key).find((o) => o.key === k)?.is_default ? null : k)}
      options={choices(key).map((o) => ({ key: o.key, label: o.label, note: o.price ? `+${formatRupiah(o.price)}` : undefined }))}
    />
  );
  const name = profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || 'Siko Kopi';

  return (
    <SubPage
      staged
      title="Pengaturan"
      wall={
        <View style={styles.wall}>
          <NameCup scale={0.8} name={name} phase={phase} />
          {/* Stikernya ditempel ulang tiap seleranya diganti. */}
          <Bump on={`${taste.gula?.key} ${taste.susu?.key}`} style={{ flex: 1 }}>
            <CupLabel title="Seleramu" lines={label.length ? label : ['Racikan standar']} style={styles.label} />
          </Bump>
        </View>
      }>
      <SheetTitle>Selera</SheetTitle>
      <Text style={styles.text}>Ditempel otomatis di tiap minuman baru. Tetap bisa diubah per minuman.</Text>
      {menuOptions.length === 0 && menuLoading ? (
        <>
          <Skeleton style={{ height: 50, marginTop: 40 }} />
          <Skeleton style={{ height: 98, marginTop: 40 }} />
        </>
      ) : menuOptions.length === 0 ? (
        <Text style={[styles.text, { marginTop: 10 }]}>Pilihan gula dan susu belum bisa dimuat.</Text>
      ) : (
        <>
          <Text style={styles.group}>Gula</Text>
          {grid('gula', 5, (k) => update({ sugar: k }))}
          <Text style={styles.group}>Susu</Text>
          {grid('susu', 2, (k) => update({ milk: k }))}
        </>
      )}
      <Field label="Alergi" value={allergy} onChangeText={(v) => update({ allergy: v })} maxLength={60} placeholder="Contoh: kacang, laktosa" />
      <Text style={[styles.text, { marginTop: 6 }]}>Ditulis di catatan barista tiap pesanan, dan kami ingatkan kalau menunya mengandung itu. Disimpan di HP ini saja.</Text>

      <SheetTitle>Tampilan</SheetTitle>
      <AuthTabs labels={['Terang', 'Gelap']} index={theme === 'dark' ? 1 : 0} onChange={(i) => update({ theme: i ? 'dark' : 'light' })} />
      <SheetTitle>Bahasa</SheetTitle>
      <AuthTabs labels={['Indonesia', 'English']} index={language === 'en' ? 1 : 0} onChange={(i) => update({ language: i ? 'en' : 'id' })} />

      {user && (
        <>
          <SheetTitle>Notifikasi</SheetTitle>
          <SwitchRow title="Promo dan kabar kafe" hint="Status pesanan tetap dikirim walau ini dimatikan." value={promo} onChange={togglePromo} />
          <Notice text={promoError} />
        </>
      )}

      {addresses.length > 0 && (
        <>
          <SheetTitle>Alamat tersimpan</SheetTitle>
          {addresses.map((a, i) => (
            <Animated.View key={a} entering={fadeIn} exiting={fadeOut} layout={layoutShift} style={[styles.address, i > 0 && styles.divider]}>
              <Ionicons name="location" size={20} color={dark ? Fixed.pink : Senja.ink} />
              <Text raw style={styles.addressText}>{a}</Text>
              <Pressable onPress={() => update({ addresses: addresses.filter((x) => x !== a) })} accessibilityRole="button" accessibilityLabel={`${t('Hapus alamat')} ${a}`} style={({ pressed }) => [styles.trash, pressed && { backgroundColor: Senja.pink, transform: [{ scale: 0.92 }] }]}>
                <Ionicons name="trash-outline" size={19} color={Senja.ink} />
              </Pressable>
            </Animated.View>
          ))}
        </>
      )}

      {user && (
        <Fold box title="Hapus akun" icon="trash-outline" style={{ marginTop: 32 }}>
          <Text style={styles.text}>Profil, voucher, stempel, dan ulasanmu dihapus permanen. Catatan penjualan kafe tetap ada tanpa namamu.</Text>
          <AuthInput label={`Ketik ${CONFIRM_WORD} untuk melanjutkan`} value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} maxLength={10} error={error || null} />
          <Btn title="Hapus akunku" bg={Senja.pink} style={{ marginTop: 12, marginRight: 4 }} busy={busy} disabled={confirm.trim().toUpperCase() !== CONFIRM_WORD} onPress={remove} />
        </Fold>
      )}
    </SubPage>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wall: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  label: { minHeight: 124, backgroundColor: Fixed.field, transform: [{ rotate: '1.2deg' }] },
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  group: { marginTop: 14, marginBottom: 6, fontSize: 14, lineHeight: 20, fontWeight: '900', color: Senja.ink },
  address: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 6 },
  divider: { borderTopWidth: 2, borderColor: Senja.faint },
  addressText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: Senja.ink },
  trash: { width: 44, height: 44, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, alignItems: 'center', justifyContent: 'center' },
});
