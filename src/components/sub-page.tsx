import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import BrightWall from '@/components/bright-wall';
import Brutal from '@/components/brutal';
import Staged from '@/components/staged';
import SunsetBackground from '@/components/sunset-background';
import { Text } from '@/components/text';
import { Fixed, Palette } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { useSeen } from '@/hooks/use-seen';
import { routes } from '@/lib/routes';

interface SubPageProps {
  title: string;
  right?: React.ReactNode;
  // Tanpa tombol kembali: halaman tab.
  tab?: boolean;
  // Dinding kafe dengan benda utama halaman ini. Selalu cerah, jadi isinya memakai warna Fixed.
  wall: React.ReactNode;
  wallStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => Promise<unknown>;
  // Menempel di bawah layar, di luar bagian yang digulir.
  footer?: React.ReactNode;
  // Bagian-bagian di lembarnya muncul bergiliran, dan isinya tahu kapan bagiannya terlihat (usePartSeen).
  staged?: boolean;
  children?: React.ReactNode;
}

// Kerangka halaman di dalam Profil: judul, dinding kafe, lalu lembar kertas berisi pilihannya.
export default function SubPage({ title, right, tab, wall, wallStyle, onRefresh, footer, staged, children }: SubPageProps) {
  const styles = useStyles(makeStyles);
  const { bottom } = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const { seen, scroller, onSheet, onPart } = useSeen<string>();
  const refresh = async () => {
    setRefreshing(true);
    await onRefresh?.();
    setRefreshing(false);
  };
  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            {...scroller}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1 }}
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}>
            <View style={styles.header}>
              {!tab && (
                <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.home))}>
                  <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
                </Brutal>
              )}
              <Text style={[styles.title, tab && styles.titleTab]} accessibilityRole="header">{title}</Text>
              {right}
            </View>
            <BrightWall style={[styles.wall, wallStyle]}>{wall}</BrightWall>
            <View style={[styles.sheet, { paddingBottom: 32 + (tab || footer ? 0 : bottom) }]} onLayout={onSheet}>
              {staged ? <Staged seen={seen} onPart={onPart}>{children}</Staged> : children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
        {footer}
      </SafeAreaView>
    </SunsetBackground>
  );
}

// Judul dan penjelasan langsung di dinding.
export function WallText({ title, text, children, style }: { title: string; text?: string; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={fixed.title} accessibilityRole="header">{title}</Text>
      {text && <Text style={fixed.text}>{text}</Text>}
      {children}
    </View>
  );
}

const fixed = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.4, color: Fixed.ink },
  text: { marginTop: 3, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Fixed.ink },
});

const makeStyles = (Senja: Palette) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 75, paddingLeft: 16, paddingRight: 19, paddingVertical: 14 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.5, color: Senja.title },
  titleTab: { fontSize: 32, lineHeight: 40, letterSpacing: -0.6 },
  wall: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 22, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink },
  sheet: { flexGrow: 1, paddingHorizontal: 16, backgroundColor: Senja.cream },
});
