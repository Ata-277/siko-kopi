import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import SunsetBackground from '@/components/sunset-background';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useConfig } from '@/context/config-context';
import { APP_VERSION } from '@/lib/telemetry';

export default function ForceUpdate() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { config, refresh } = useConfig();

  return (
    <SunsetBackground narrow>
      <View style={styles.center}>
        <Brutal bg={Senja.yellow} radius={18} offset={6} style={{ alignSelf: 'stretch' }} innerStyle={styles.box}>
          <Ionicons name="rocket" size={56} color={Senja.ink} />
          <Text style={styles.title} accessibilityRole="header">Update dulu, ya</Text>
          <Text style={styles.body}>
            Versi {APP_VERSION} sudah tidak didukung. Minimal versi {config.minVersion} supaya pesanan dan pembayaran tetap aman.
          </Text>
        </Brutal>
        {config.updateUrl !== '' && (
          <Brutal bg={Senja.orange} style={styles.btn} innerStyle={styles.btnInner} label="Buka halaman update" onPress={() => Linking.openURL(config.updateUrl)}>
            <Text style={styles.btnText}>Update sekarang</Text>
          </Brutal>
        )}
        <Brutal bg={Senja.cream} style={styles.btn} innerStyle={styles.btnInner} label="Cek ulang versi minimal" onPress={refresh}>
          <Text style={styles.btnText}>Cek lagi</Text>
        </Brutal>
      </View>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 20, gap: 14 },
  box: { alignItems: 'center', gap: 10, padding: 24 },
  title: { fontSize: 26, fontWeight: '900', color: Senja.ink },
  body: { fontSize: 15, fontWeight: '600', color: Senja.ink, textAlign: 'center', lineHeight: 22 },
  btn: { alignSelf: 'stretch' },
  btnInner: { paddingVertical: 14, alignItems: 'center' },
  btnText: { fontSize: 17, fontWeight: '900', color: Senja.ink },
});
