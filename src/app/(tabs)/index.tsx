import { StatusBar } from 'expo-status-bar';
import { router, useIsFocused } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Reveal } from '@/components/auth-form';
import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import { ActiveOrderCard, Announcements, CheckInNudge } from '@/components/home-status';
import ProductList from '@/components/product-list';
import ProductRail from '@/components/product-rail';
import PromoKiosk from '@/components/promo-kiosk';
import SearchField from '@/components/search-field';
import SunsetBackground from '@/components/sunset-background';
import SunsetScene from '@/components/sunset-scene';
import { Btn } from '@/components/ui';
import UsualOrder, { useUsual } from '@/components/usual-order';
import VisitSigns from '@/components/visit-signs';
import { colorAt, Fixed, isDarkSky, Palette, SKY } from '@/constants/senja';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { useT } from '@/context/language';
import { useProducts } from '@/context/products-context';
import { Category, CATEGORY_LABEL, Product } from '@/data/products';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useQuickAdd } from '@/hooks/use-quick-add';
import { PHASE_TAGLINE } from '@/lib/day-phase';
import { upcomingPromos } from '@/lib/promo';

export default function HomeScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const mode = useThemeMode();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { products, allProducts, popularIds, loading, promosRead, reload } = useProducts();
  const { profile } = useAuth();
  const { add, toast } = useQuickAdd();
  const usual = useUsual();
  const [search, setSearch] = useState('');
  const phase = useDayPhase();
  const now = phase ?? 'sore';
  const t = useT();
  const userName = profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || '';

  const greeting = t(`${phase ? `Selamat ${phase}` : 'Halo'}${userName ? `, ${userName}` : ''}!`);
  // Nama panjang mengecilkan huruf, supaya sapaan tetap satu baris di HP kecil.
  const greetingSize = Math.min(30, Math.floor(560 / greeting.length));

  const query = search.trim().toLowerCase();
  const results = query ? products.filter((p) => `${p.name} ${p.description} ${p.tasting ?? ''}`.toLowerCase().includes(query)) : [];
  const categories = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => products.some((p) => p.category === c));
  const openMenu = (cat: Category | 'semua') => router.navigate({ pathname: '/menu', params: { cat } });

  // Pintu kios promo digulung naik saat kiosnya terlihat, bukan saat masih di bawah layar.
  const [kioskSeen, setKioskSeen] = useState(false);
  const place = useRef({ kiosk: Infinity, screen: 0, scroll: 0 });
  const look = (change: Partial<typeof place.current>) => {
    const p = Object.assign(place.current, change);
    if (p.scroll + p.screen > p.kiosk + 200) setKioskSeen(true);
  };

  // Tiap menu tampil sekali saja: yang sudah ada di atas tidak diulang di bawah.
  const promos = products.filter((p) => p.originalPrice);
  const upcoming = upcomingPromos(allProducts, 3).map((day) => day.filter((p) => !p.hidden));
  const shown = new Set([...usual.map((u) => u.product.id), ...promos.map((p) => p.id)]);
  const fresh = (list: Product[]) => list.filter((p) => !shown.has(p.id));
  const popular = fresh(popularIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p));
  popular.forEach((p) => shown.add(p.id));

  return (
    <SunsetBackground>
      {focused && <StatusBar style={isDarkSky(mode, now) ? 'light' : 'dark'} />}
      <View style={{ height: insets.top, backgroundColor: SKY[mode][now] }} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32 }}
        onLayout={(e) => look({ screen: e.nativeEvent.layout.height })}
        onScroll={kioskSeen ? undefined : (e) => look({ scroll: e.nativeEvent.contentOffset.y })}
        scrollEventThrottle={64}>
        {/* Saat mencari, langitnya menutup supaya hasilnya tidak tertutup keyboard. */}
        <Reveal open={!query}>
          <SunsetScene phase={now} greeting={greeting} greetingSize={greetingSize} tagline={phase ? PHASE_TAGLINE[phase] : ''} />
        </Reveal>
        <View style={[styles.counter, !query && { paddingBottom: 0 }]}>
          <SearchField value={search} onChange={setSearch} placeholder="Mau minum apa?" />
          <Reveal open={!query}><View style={{ paddingTop: 3 }}><VisitSigns /></View></Reveal>
        </View>

        {query ? (
          <View style={styles.results}>
            <Text style={styles.resultTitle}>{results.length ? `${results.length} menu ketemu` : `"${search.trim()}" nggak ketemu`}</Text>
            {results.length > 0 ? (
              <Brutal bg={Senja.cream} innerStyle={{ paddingHorizontal: 14 }}><ProductList products={results} onAdd={add} /></Brutal>
            ) : (
              <>
                <Text style={styles.hint}>Coba kata lain, atau pilih langsung dari menu.</Text>
                <Btn title="Lihat semua menu" onPress={() => openMenu('semua')} style={{ marginTop: 16 }} />
              </>
            )}
          </View>
        ) : (
          <>
            <ActiveOrderCard />
            <Announcements />
            {loading && products.length === 0 ? (
              <ActivityIndicator size="large" color={Senja.ink} style={{ height: 190 }} />
            ) : (
              <>
                <UsualOrder lines={usual} onAdd={add} />
                <View onLayout={(e) => look({ kiosk: e.nativeEvent.layout.y })}>
                  <PromoKiosk products={promos} upcoming={upcoming} phase={now} seen={kioskSeen} failed={!promosRead} busy={loading} onRetry={reload} onAdd={add} />
                </View>
                <CheckInNudge />
                <ProductRail title="Lagi laris" products={popular} ranked={popular.length === popularIds.length} onAdd={add} />
                <ProductRail title="Menu baru" products={fresh(products.filter((p) => p.isNew))} onAdd={add} />

                <View style={styles.end}>
                  <Text style={styles.endTitle} accessibilityRole="header">Belum nemu yang pas?</Text>
                  <View style={styles.cats}>
                    {categories.map((c, i) => (
                      <Brutal key={c} bg={mode === 'dark' ? colorAt(i, Fixed) : Senja.cream} radius={999} offset={3} innerStyle={styles.cat} label={CATEGORY_LABEL[c]} onPress={() => openMenu(c)}>
                        <Text style={styles.catText}>{CATEGORY_LABEL[c]}</Text>
                      </Brutal>
                    ))}
                  </View>
                  <Btn title="Lihat semua menu" onPress={() => openMenu('semua')} style={{ marginTop: 14 }} />
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
      {toast}
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  counter: { paddingLeft: 16, paddingRight: 19, paddingVertical: 14, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  results: { padding: 16 },
  resultTitle: { marginBottom: 12, fontSize: 20, fontWeight: '900', color: Senja.title },
  hint: { marginTop: -6, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  end: { marginTop: 32, paddingLeft: 16, paddingRight: 20 },
  endTitle: { marginBottom: 12, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.3, color: Senja.title },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cat: { height: 44, paddingHorizontal: 14, justifyContent: 'center' },
  // Tombolnya krem atau cerah di kedua mode, jadi tulisannya selalu gelap.
  catText: { fontSize: 14, fontWeight: '800', color: Fixed.ink },
});
