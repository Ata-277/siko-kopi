import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import SunsetBackground from '@/components/sunset-background';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { routes } from '@/lib/routes';
import { logEvent } from '@/lib/telemetry';

export default function NotFoundScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const pathname = usePathname();

  useEffect(() => {
    logEvent('deeplink', `rute tidak dikenal: ${pathname}`);
  }, [pathname]);

  return (
    <SunsetBackground narrow>
      <View style={styles.center}>
        <Brutal bg={Senja.lilac} radius={18} offset={6} style={{ alignSelf: 'stretch' }} innerStyle={styles.box}>
          <Ionicons name="compass-outline" size={56} color={Senja.ink} />
          <Text style={styles.title} accessibilityRole="header">Halaman nggak ketemu</Text>
          <Text style={styles.body}>Link {pathname} sudah tidak berlaku atau salah ketik.</Text>
        </Brutal>
        <Brutal bg={Senja.orange} style={{ alignSelf: 'stretch' }} innerStyle={styles.btn} label="Kembali ke beranda" onPress={() => router.replace(routes.home)}>
          <Text style={styles.btnText}>Ke beranda</Text>
        </Brutal>
      </View>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 20, gap: 14 },
  box: { alignItems: 'center', gap: 10, padding: 24 },
  title: { fontSize: 24, fontWeight: '900', color: Senja.ink, textAlign: 'center' },
  body: { fontSize: 14, fontWeight: '600', color: Senja.inkSoft, textAlign: 'center' },
  btn: { paddingVertical: 14, alignItems: 'center' },
  btnText: { fontSize: 17, fontWeight: '900', color: Senja.ink },
});
