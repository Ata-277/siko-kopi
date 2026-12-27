import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Catalog from '@/components/admin-menu/catalog';
import MenuForm, { Draft, draftOf, newDraft } from '@/components/admin-menu/form';
import RacikanBoard from '@/components/admin-menu/racikan';
import StockBoard from '@/components/admin-menu/stock';
import { AuthTabs } from '@/components/auth-form';
import SearchField from '@/components/search-field';
import Skeleton from '@/components/skeleton';
import { Btn, Notice, Screen } from '@/components/ui';
import { Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useProducts } from '@/context/products-context';
import { useStyles } from '@/context/theme';
import { AdminOption, fetchAllOptions } from '@/lib/admin-api';
import { cafeError } from '@/lib/cafe-api';

const VIEWS = ['Stok', 'Racikan', 'Atur menu'];
const [STOCK, RACIKAN, EDIT] = [0, 1, 2];

// Stok dan racikan untuk semua admin; menambah, mengubah, dan menyembunyikan menu khusus owner.
export default function AdminMenuScreen() {
  const styles = useStyles(makeStyles);
  const { isOwner } = useAuth();
  const { allProducts, live, loading, reload } = useProducts();
  const [view, setView] = useState(STOCK);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState('');
  const [options, setOptions] = useState<AdminOption[] | null>(null);
  const [optionsError, setOptionsError] = useState('');

  const loadOptions = useCallback(
    () => fetchAllOptions().then((list) => { setOptions(list); setOptionsError(''); }).catch((e) => setOptionsError(cafeError(e))),
    []
  );
  useFocusEffect(
    useCallback(() => {
      reload();
      loadOptions();
    }, [reload, loadOptions])
  );

  const open = (to: number) => {
    setView(to);
    setSaved('');
  };
  const edit = (next: Draft) => {
    open(EDIT);
    setDraft(next);
  };
  const editing = view === EDIT && draft !== null;
  const waiting = loading && allProducts.length === 0;
  // Menu cadangan hanya untuk dilihat pelanggan; id-nya beda dengan yang di database.
  const listed = live && view !== RACIKAN && !editing;

  return (
    <Screen
      title="Menu"
      back={false}
      page={`${view}-${editing}`}
      onRefresh={async () => { reload(); await loadOptions(); }}
      right={isOwner && live && !editing && <Btn title="Tambah" icon="add" small label="Tambah menu baru" onPress={() => edit(newDraft)} />}
      top={<View style={styles.tabs}><AuthTabs small labels={isOwner ? VIEWS : VIEWS.slice(0, EDIT)} index={view} onChange={open} /></View>}
      sticky={listed && <View style={styles.search}><SearchField value={query} onChange={setQuery} placeholder="Cari menu" /></View>}>
      {view === RACIKAN ? (
        <>
          <Notice text={optionsError && `Racikan belum terbaca. ${optionsError}`} />
          {options ? <RacikanBoard options={options} onChanged={loadOptions} /> : optionsError ? <Btn title="Coba lagi" icon="refresh" onPress={loadOptions} /> : <Waiting label="Memuat racikan" />}
        </>
      ) : waiting ? (
        <Waiting label="Memuat menu" />
      ) : !live ? (
        <>
          <Notice text="Menu dari database belum terbaca, jadi belum bisa diubah." />
          <Btn title="Coba lagi" icon="refresh" busy={loading} onPress={reload} />
        </>
      ) : view === STOCK ? (
        <StockBoard products={allProducts} query={query} onChanged={reload} />
      ) : draft ? (
        <MenuForm key={draft.id ?? 'baru'} draft={draft} products={allProducts} onChange={(form) => setDraft({ ...draft, form })} onClose={() => setDraft(null)} onSaved={(text) => { setDraft(null); setSaved(text); reload(); }} />
      ) : (
        <>
          <Notice text={saved} ok />
          <Catalog products={allProducts} query={query} onEdit={(p) => edit(draftOf(p))} onChanged={reload} />
        </>
      )}
    </Screen>
  );
}

const Waiting = ({ label }: { label: string }) => (
  <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite">
    <Skeleton style={{ width: '40%', height: 24, marginTop: 8 }} />
    {[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ height: 78, marginTop: 12 }} />)}
  </View>
);

const makeStyles = (Senja: Palette) => StyleSheet.create({
  tabs: { marginBottom: 14 },
  // Menempel di atas saat digulir, jadi latarnya menutup isi yang lewat di bawahnya.
  search: { marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 13, marginBottom: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
});
