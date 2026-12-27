import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Brutal from '@/components/brutal';
import SunsetBackground from '@/components/sunset-background';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { routes } from '@/lib/routes';

// Penjaga layar admin di aplikasi. Ini hanya lapisan tampilan:
// izin yang sebenarnya dicek di database (RLS + fungsi admin_*).
export default function AdminGuard({ children }: { children: React.ReactNode }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { isAdmin, profile, user, isLoading } = useAuth();

  if (isLoading || (user && !profile)) {
    return (
      <SunsetBackground narrow>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Senja.ink} />
        </View>
      </SunsetBackground>
    );
  }

  if (!isAdmin) {
    return (
      <SunsetBackground narrow>
        <SafeAreaView style={styles.center}>
          <Brutal bg={Senja.pink} innerStyle={styles.box}>
            <Ionicons name="lock-closed" size={44} color={Senja.ink} />
            <Text style={styles.title} accessibilityRole="header">Khusus admin kedai</Text>
            <Text style={styles.body}>Akunmu tidak punya akses ke dashboard pesanan.</Text>
          </Brutal>
          <Brutal bg={Senja.yellow} style={{ alignSelf: 'stretch', marginTop: 16 }} innerStyle={styles.button} onPress={() => router.replace(routes.home)}>
            <Text style={styles.buttonText}>Kembali ke beranda</Text>
          </Brutal>
        </SafeAreaView>
      </SunsetBackground>
    );
  }

  return <>{children}</>;
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  box: { alignItems: 'center', gap: 8, padding: 24 },
  title: { fontSize: 22, fontWeight: '900', color: Senja.ink },
  body: { fontSize: 14, color: Senja.ink, textAlign: 'center' },
  button: { paddingVertical: 14, alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
});
