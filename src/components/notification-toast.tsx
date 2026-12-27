import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { fadeIn, fadeOut } from '@/constants/motion';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { screenFor } from '@/hooks/use-order-notifications';
import type { AppNotification } from '@/lib/orders-api';

// Pengganti push lokal saat HP tidak bisa menampilkan notifikasi (web / izin ditolak).
export default function NotificationToast({ item, onClose }: { item: AppNotification | null; onClose: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!item) return;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <Animated.View key={item.id} entering={fadeIn} exiting={fadeOut} style={[styles.wrap, { top: insets.top + 8 }]} pointerEvents="box-none">
      {/* Area isi dan tombol tutup bersebelahan: tombol tidak boleh bersarang di dalam tombol. */}
      <View style={styles.toast}>
        <Pressable
          style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}
          onPress={() => {
            onClose();
            router.push(screenFor(item) as never);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.body.replace(/\.$/, "")}. Ketuk untuk lihat detail`}
          accessibilityLiveRegion="assertive">
          <Ionicons name="notifications" size={22} color={Senja.ink} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
          </View>
        </Pressable>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Tutup notifikasi">
          <Ionicons name="close" size={20} color={Senja.ink} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 1000, alignItems: 'center' },
  toast: {
    width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', paddingLeft: 14,
    borderRadius: 14, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.yellow,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '900', color: Senja.ink },
  body: { fontSize: 13, color: Senja.ink, marginTop: 2 },
});
