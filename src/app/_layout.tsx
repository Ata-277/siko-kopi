import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { CartProvider } from '@/context/cart-context';
import { ProductsProvider } from '@/context/products-context';

SplashScreen.preventAutoHideAsync();

// Penjaga rute: memeriksa status login setiap kali rute atau sesi berubah
function RouteGuard() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Sesi masih diperiksa, jangan pindah halaman dulu
    if (isLoading) return;

    const inAuthGroup = (segments[0] as string) === '(auth)';

    if (!user && !inAuthGroup) {
      // Belum login tapi mencoba membuka halaman aplikasi
      router.replace('/intro');
    } else if (user && inAuthGroup) {
      // Sudah login tapi masih di halaman login
      router.replace('/');
    }
  }, [user, isLoading, segments, router]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Halaman login dan daftar */}
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />

        {/* Grup (tabs) berisi halaman utama, header disembunyikan */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />

        {/* Detail produk: tombol back dibuat sendiri di atas gambar */}
        <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
      </Stack>

      {/* Menutupi layar selama sesi diperiksa, supaya halaman login tidak berkedip */}
      {isLoading && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#FF7A3D" />
        </View>
      )}
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      {/* AuthProvider paling luar: status login dipakai penjaga rute dan semua halaman */}
      <AuthProvider>
        {/* CartProvider: semua halaman berbagi satu keranjang */}
        <CartProvider>
          {/* ProductsProvider: produk dari API diambil sekali, dipakai semua halaman */}
          <ProductsProvider>
            <RouteGuard />
          </ProductsProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF0E3',
  },
});
