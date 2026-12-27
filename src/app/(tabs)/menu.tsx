import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import MenuTabs, { MenuTab, TAB_COLOR, useKindColor } from '@/components/menu-tabs';
import ProductList from '@/components/product-list';
import SearchField from '@/components/search-field';
import Skeleton from '@/components/skeleton';
import SunsetBackground from '@/components/sunset-background';
import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { useProducts } from '@/context/products-context';
import { ThemeScope, useStyles } from '@/context/theme';
import { Category, CATEGORY_LABEL, Product } from '@/data/products';
import { useFadingColor } from '@/hooks/use-fading-color';
import { useQuickAdd } from '@/hooks/use-quick-add';
import { Filter, FILTER_LABEL, matchesFilter, toggleFilter, usefulFilters } from '@/lib/menu-filter';
import { routes } from '@/lib/routes';

const soldOutLast = (a: Product, b: Product) => Number(a.available === false) - Number(b.available === false);

// Buku menu: pembatas per jenis di atas, isinya satu lembar kertas.
export default function MenuScreen() {
  const styles = useStyles(makeStyles);
  const { cat } = useLocalSearchParams<{ cat?: string }>();
  const { products, popularIds, loading, error, reload } = useProducts();
  const { add, toast } = useQuickAdd();
  const [tab, setTab] = useState<MenuTab>('semua');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [search, setSearch] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);
  const headerHeight = useRef(0);

  // Dibuka dari kategori di Beranda.
  useEffect(() => {
    if (cat) setTab(cat in CATEGORY_LABEL ? (cat as Category) : 'semua');
  }, [cat]);

  const categories = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => products.some((p) => p.category === c));
  const tabs: MenuTab[] = ['semua', ...categories];
  const color = useFadingColor(Fixed[TAB_COLOR[tab]]);
  const kindColor = useKindColor();
  const t = useT();

  // Halaman baru masuk dari arah pembatasnya.
  const place = tabs.indexOf(tab);
  const lastPlace = useRef(place);
  const slide = useSharedValue(0);
  const shown = useSharedValue(1);
  useEffect(() => {
    if (lastPlace.current === place) return;
    slide.value = place > lastPlace.current ? 24 : -24;
    shown.value = 0;
    lastPlace.current = place;
    const timing = { duration: Motion.duration.tab, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion };
    slide.value = withTiming(0, timing);
    shown.value = withTiming(1, timing);
  }, [place, slide, shown]);
  const page = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: slide.value }] }));

  const openTab = (next: MenuTab) => {
    setTab(next);
    // Kalau sudah jauh di bawah, halaman baru tetap dibaca dari atas.
    if (scrollY.current > headerHeight.current) scroll.current?.scrollTo({ y: headerHeight.current, animated: false });
  };

  const query = search.trim().toLowerCase();
  const results = products.filter((p) => `${p.name} ${p.description} ${p.tasting ?? ''}`.toLowerCase().includes(query)).sort(soldOutLast);

  const inTab = tab === 'semua' ? products : products.filter((p) => p.category === tab);
  const list = inTab.filter((p) => filters.every((f) => matchesFilter(f, p, popularIds))).sort(soldOutLast);
  // Menu tanpa jenis (daftar cadangan saat offline) tampil tanpa judul.
  const sections = [...categories, undefined].map((c) => ({ c, items: list.filter((p) => p.category === c) })).filter((s) => s.items.length > 0);

  const header = (
    <View key="atas" style={styles.header} onLayout={(e) => { headerHeight.current = e.nativeEvent.layout.height; }}>
      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">Menu</Text>
        <Brutal label="Favorit" bg={Fixed.pink} radius={10} offset={3} innerStyle={styles.favorite} onPress={() => router.push(routes.favorites)}>
          <Ionicons name="heart" size={22} color={Fixed.ink} />
        </Brutal>
      </View>
      <SearchField value={search} onChange={setSearch} placeholder="Cari kopi, teh, atau rasa" />
      {error && (
        <Brutal bg={Fixed.pink} style={{ marginTop: 14 }} innerStyle={{ padding: 12 }} onPress={reload}>
          <Text style={styles.error}>Server lagi nggak bisa dihubungi. Ketuk buat coba lagi.</Text>
        </Brutal>
      )}
    </View>
  );

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1 }}
          stickyHeaderIndices={query ? [] : [1]}
          onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={64}>
          {header}
          {query ? (
            <View key="cari" style={[styles.paper, styles.results]}>
              <Text style={styles.section}>{results.length ? `${results.length} menu ketemu` : `"${search.trim()}" nggak ketemu`}</Text>
              {results.length > 0 ? (
                <ProductList products={results} onAdd={add} />
              ) : (
                <>
                  <Text style={styles.hint}>Coba kata lain, misalnya "latte" atau "teh".</Text>
                  <Btn title="Hapus pencarian" onPress={() => setSearch('')} style={{ marginTop: 16 }} />
                </>
              )}
            </View>
          ) : (
            <View key="pembatas" style={styles.binder}>
              {/* Pembatas dan pitanya selalu berwarna cerah, jadi isinya memakai warna terang juga di mode gelap. */}
              <ThemeScope mode="light">
                <MenuTabs tabs={tabs} current={tab} onChange={openTab} />
                <Animated.View style={[styles.band, color]}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
                    {usefulFilters(inTab, popularIds, filters).map((f) => (
                      <FilterChip key={f} label={FILTER_LABEL[f]} on={filters.includes(f)} onPress={() => setFilters((now) => toggleFilter(now, f))} />
                    ))}
                  </ScrollView>
                </Animated.View>
              </ThemeScope>
            </View>
          )}
          {!query && (
            <View key="isi" style={[styles.paper, { flexGrow: 1 }]}>
              <Animated.View style={page}>
                {loading && products.length === 0 ? (
                  <View style={{ paddingTop: 24 }} accessible accessibilityLabel={t('Memuat menu')} accessibilityLiveRegion="polite">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <View key={i} style={styles.waiting}>
                        <Skeleton style={{ width: 78, height: 78 }} />
                        <View style={{ flex: 1, gap: 8 }}>
                          <Skeleton style={{ width: i % 2 ? '60%' : '75%', height: 20 }} />
                          <Skeleton style={{ width: '50%', height: 14 }} />
                        </View>
                      </View>
                    ))}
                  </View>
                ) : list.length === 0 ? (
                  <View style={{ paddingTop: 20 }}>
                    <Text style={styles.section}>Belum ada yang cocok</Text>
                    <Text style={styles.hint}>Lepas satu filter, atau hapus semuanya.</Text>
                    <Btn title="Hapus filter" onPress={() => setFilters([])} style={{ marginTop: 16 }} />
                  </View>
                ) : (
                  sections.map(({ c, items }, s) => (
                    <View key={c ?? 'lain'}>
                      {tab === 'semua' && c && <Text style={[styles.section, { color: kindColor(c) }]} accessibilityRole="header">{CATEGORY_LABEL[c]}</Text>}
                      <ProductList products={items} onAdd={add} stageFrom={sections.slice(0, s).reduce((n, x) => n + x.items.length, 0)} />
                    </View>
                  ))
                )}
              </Animated.View>
            </View>
          )}
        </ScrollView>
        {toast}
      </SafeAreaView>
    </SunsetBackground>
  );
}

// Centangnya mendorong keluar dari dalam kepingan, dan warnanya memudar dari krem ke hitam.
function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  const t = useT();
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    fill.value = withTiming(on ? 1 : 0, { duration: Motion.duration.fast, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
  }, [on, fill]);
  const chip = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(fill.value, [0, 1], [Fixed.cream, Fixed.ink]) }));
  const check = useAnimatedStyle(() => ({ width: fill.value * 21, opacity: fill.value, transform: [{ scale: 0.4 + fill.value * 0.6 }] }));
  return (
    <Pressable hitSlop={{ top: 6, bottom: 6 }} onPress={onPress} accessibilityRole="button" accessibilityLabel={t(label)} aria-pressed={on}>
      {({ pressed }) => (
        <Animated.View style={[styles.filter, chip, pressed && { transform: [{ scale: 0.95 }] }]}>
          <Animated.View style={[styles.check, check]}><Ionicons name="checkmark" size={16} color={Fixed.cream} /></Animated.View>
          <Text style={[styles.filterText, on && { color: Fixed.cream }]}>{label}</Text>
        </Animated.View>
      )}
    </Pressable>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  header: { paddingLeft: 16, paddingRight: 19, paddingTop: 14, paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '900', letterSpacing: -0.6, color: Senja.title },
  favorite: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: 14, fontWeight: '700', color: Fixed.ink },
  // Menempel di atas saat digulir, jadi latarnya harus menutup isi di belakangnya.
  binder: { paddingTop: 6, backgroundColor: Senja.bg },
  band: { borderTopWidth: 3, borderBottomWidth: 3, borderColor: Fixed.ink },
  filters: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  filter: { height: 38, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, borderRadius: 9, borderWidth: 2, borderColor: Senja.ink },
  check: { overflow: 'hidden' },
  waiting: { flexDirection: 'row', gap: 12, paddingBottom: 28 },
  filterText: { fontSize: 14, fontWeight: '800', color: Senja.ink },
  paper: { paddingLeft: 16, paddingRight: 16, paddingBottom: 28, backgroundColor: Senja.cream },
  results: { flexGrow: 1, borderTopWidth: 3, borderColor: Senja.ink },
  section: { marginTop: 22, marginBottom: 2, fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4, color: Senja.title },
  hint: { marginTop: 2, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
});
