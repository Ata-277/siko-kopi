import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useConfig } from '@/context/config-context';

export default function StatusBanner() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { isOnline, config, canUpdate } = useConfig();
  const insets = useSafeAreaInsets();

  let banner: { icon: keyof typeof Ionicons.glyphMap; text: string; bg: string; onPress?: () => void } | null = null;
  if (!isOnline) {
    banner = { icon: 'cloud-offline', text: 'Kamu offline. Menu & keranjang tetap jalan, pesanan nunggu sinyal.', bg: Senja.pink };
  } else if (config.maintenanceMessage) {
    banner = { icon: 'construct', text: config.maintenanceMessage, bg: Senja.yellow };
  } else if (canUpdate && config.updateUrl) {
    banner = { icon: 'arrow-up-circle', text: 'Versi baru Siko Kopi tersedia. Ketuk untuk update.', bg: Senja.lilac, onPress: () => Linking.openURL(config.updateUrl) };
  }
  if (!banner) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 6 }]}>
      <Pressable
        onPress={banner.onPress}
        disabled={!banner.onPress}
        accessibilityRole={banner.onPress ? 'button' : 'alert'}
        accessibilityLiveRegion="polite"
        style={[styles.pill, { backgroundColor: banner.bg }]}>
        <Ionicons name={banner.icon} size={16} color={Senja.ink} />
        <Text style={styles.text} maxFontSizeMultiplier={1.4}>{banner.text}</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 50 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 560,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: Senja.ink,
  },
  text: { flexShrink: 1, fontSize: 12, fontWeight: '900', color: Senja.ink },
});
