import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import AddButton from '@/components/add-button';
import Brutal from '@/components/brutal';
import CartStrip from '@/components/cart-strip';
import CupLabel from '@/components/cup-label';
import NameCup from '@/components/name-cup';
import PopIn from '@/components/pop-in';
import ProductList from '@/components/product-list';
import Rise from '@/components/rise';
import SubPage, { WallText } from '@/components/sub-page';
import { Text } from '@/components/text';
import { Btn, SheetTitle } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { useStyles, useThemeMode } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useQuickAdd } from '@/hooks/use-quick-add';
import { useSavedRacikan } from '@/hooks/use-saved-racikan';
import { routes } from '@/lib/routes';

export default function FavoriteScreen() {
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  const { profile } = useAuth();
  const { items, favorites, toggleFavorite } = useCart();
  const { products } = useProducts();
  const { list: recipes, remove } = useSavedRacikan();
  const { add, toast } = useQuickAdd();
  const phase = useDayPhase();
  // Yang terakhir dilepas, supaya salah ketuk bisa dibatalkan.
  const [gone, setGone] = useState<{ name: string; undo: () => void; at: number } | null>(null);
  const liked = products.filter((p) => favorites.includes(p.id));

  const unlike = (id: number, name: string) => {
    toggleFavorite(id);
    setGone({ name, undo: () => toggleFavorite(id), at: Date.now() });
  };

  const name = profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || 'Siko Kopi';
  const nothing = liked.length === 0 && recipes.length === 0;

  return (
    <SubPage
      staged
      title="Favorit"
      footer={<>{toast}<CartStrip inset /></>}
      wall={
        recipes.length > 0 ? (
          <>
            <WallText title="Racikanmu" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.labels} snapToInterval={LABEL + 14} decelerationRate="fast">
              {recipes.map(({ saved, product, detail, price, available }, i) => (
                <PopIn key={saved.key} on order={Math.min(i, 3)} style={{ width: LABEL }}>
                  <CupLabel rawTitle title={product.name} lines={detail ? detail.split(' · ') : ['Racikan standar']} style={{ flex: 1 }}>
                    <View style={styles.labelFoot}>
                      <Text style={styles.price}>{available ? formatRupiah(price) : 'Lagi habis'}</Text>
                      <Brutal bg={Fixed.field} radius={10} offset={3} innerStyle={styles.square} label={`Hapus racikan ${product.name}`} onPress={() => { remove(saved); setGone({ name: product.name, undo: () => remove(saved), at: Date.now() }); }}>
                        <Ionicons name="trash-outline" size={19} color={Fixed.ink} />
                      </Brutal>
                      {available && <AddButton name={product.name} inCart={items.filter((i) => i.key === saved.key).reduce((n, i) => n + i.quantity, 0)} onPress={() => add(product, { options: saved.options, note: saved.note })} />}
                    </View>
                  </CupLabel>
                </PopIn>
              ))}
            </ScrollView>
          </>
        ) : (
          <View style={styles.hero}>
            <NameCup rise scale={0.8} name={name} phase={phase} />
            <WallText
              style={{ flex: 1 }}
              title={nothing ? 'Belum ada favorit' : 'Punya racikan sendiri?'}
              text={nothing ? 'Ketuk hati di menu yang kamu suka, nanti terkumpul di sini.' : 'Atur minumanmu di halaman menunya, lalu ketuk Simpan racikan ini.'}>
              {nothing && <Btn title="Lihat menu" style={styles.left} onPress={() => router.dismissTo(routes.menu)} />}
            </WallText>
          </View>
        )
      }>
      {gone && (
        <Rise key={gone.at} index={0}>
          <View style={[styles.gone, dark && { backgroundColor: Fixed.lilac }]} accessibilityLiveRegion="polite">
            <Text style={[styles.goneText, dark && { color: Fixed.ink }]}>{`${gone.name} dilepas`}</Text>
            <Btn title="Urungkan" small bg={Fixed.yellow} onPress={() => { gone.undo(); setGone(null); }} />
          </View>
        </Rise>
      )}
      {liked.length > 0 && (
        <>
          <SheetTitle>{`Menu favorit (${liked.length})`}</SheetTitle>
          <ProductList stageFrom={1} products={liked} onAdd={add} onUnlike={(p) => unlike(p.id, p.name)} />
        </>
      )}
    </SubPage>
  );
}

const LABEL = 246;
const makeStyles = (Senja: Palette) => StyleSheet.create({
  bleed: { marginHorizontal: -16, flexGrow: 0 },
  labels: { gap: 14, paddingHorizontal: 16, paddingTop: 12 },
  labelFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  price: { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  square: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  left: { alignSelf: 'flex-start', marginTop: 12 },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingLeft: 14, paddingRight: 8, paddingVertical: 7, borderRadius: 12, borderWidth: 2, borderColor: Senja.ink },
  goneText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '800', color: Senja.ink },
});
