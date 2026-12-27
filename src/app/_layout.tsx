import { DefaultTheme, ErrorBoundaryProps, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import Brutal from '@/components/brutal';
import ForceUpdate from '@/components/force-update';
import ConfirmHost from '@/components/confirm-host';
import NotificationToast from '@/components/notification-toast';
import Curtain from '@/components/curtain';
import StatusBanner from '@/components/status-banner';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { CafeProvider } from '@/context/cafe-context';
import { CartProvider } from '@/context/cart-context';
import { ConfigProvider, useConfig } from '@/context/config-context';
import { PreferencesProvider } from '@/context/preferences-context';
import { ProductsProvider } from '@/context/products-context';
import { useOrderNotifications } from '@/hooks/use-order-notifications';
import { clearAccountNotifications, routeFromNotification, syncPushToken } from '@/lib/notifications';
import { installGlobalErrorHandler, logEvent, reportError } from '@/lib/telemetry';

SplashScreen.preventAutoHideAsync();

if (Platform.OS !== 'web') {
  installGlobalErrorHandler();
  // >>> LIVE [NOTIF] tampilan notif saat app terbuka: banner, suara, badge
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  useEffect(() => {
    reportError(error, { screen: 'root' }).catch(() => {});
  }, [error]);

  return (
    <View style={styles.crash}>
      <ScrollView contentContainerStyle={styles.crashContent}>
        <Brutal bg={Senja.pink} radius={18} offset={6} innerStyle={styles.crashBox}>
          <Text style={styles.crashTitle} accessibilityRole="header">Waduh, ada yang error</Text>
          <Text style={styles.crashBody}>
            Tenang, keranjangmu aman. Laporan error sudah dikirim ke tim Siko Kopi supaya cepat diperbaiki.
          </Text>
          <Text style={styles.crashDetail} selectable>{error.message}</Text>
        </Brutal>
        <Brutal bg={Senja.yellow} innerStyle={styles.crashBtn} label="Coba muat ulang halaman" onPress={retry}>
          <Text style={styles.crashBtnText}>Coba lagi</Text>
        </Brutal>
      </ScrollView>
    </View>
  );
}

const SKIP_LOGIN = __DEV__ && process.env.EXPO_PUBLIC_SKIP_LOGIN === '1';

function RouteGuard() {
  const Senja = usePalette();
  const { user: authUser, isLoading, isAdmin, isGuest, profileReady } = useAuth();
  const user = authUser ?? (SKIP_LOGIN ? ({} as NonNullable<typeof authUser>) : null);
  const { mustUpdate } = useConfig();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    logEvent('nav', `/${segments.join('/')}`);
  }, [segments]);

  useEffect(() => {
    if (isLoading || !profileReady) return;

    const first = segments[0] as string | undefined;
    const inAuthGroup = first === '(auth)';
    const inAdmin = first === 'admin';

    if (!user && !inAuthGroup && !isGuest) {
      // Layar akun yang barusan keluar tidak boleh tertinggal di bawahnya.
      if (router.canDismiss()) router.dismissAll();
      router.replace('/intro');
    } else if (user && inAuthGroup) {
      router.replace(isAdmin ? '/admin' : '/');
    } else if (user && isAdmin && !inAdmin) {
      router.replace('/admin');
    } else if (user && !isAdmin && inAdmin) {
      router.replace('/');
    }
  }, [user, isAdmin, isGuest, isLoading, profileReady, segments, router]);

  const signedIn = !!user;
  const toast = useOrderNotifications(authUser?.id ?? null);

  const authUserId = authUser?.id;
  const lastUser = useRef(authUserId);
  useEffect(() => {
    if (lastUser.current && lastUser.current !== authUserId) clearAccountNotifications();
    lastUser.current = authUserId;
  }, [authUserId]);
  useEffect(() => {
    // >>> LIVE [PUSH] daftar token otomatis setelah login
    if (authUserId) syncPushToken();
  }, [authUserId]);
  useEffect(() => {
    if (Platform.OS === 'web' || isLoading || !signedIn) return;

    // >>> LIVE [REDIRECT] notif diketuk saat app tertutup
    routeFromNotification(router, Notifications.getLastNotificationResponse(), 'cold-start');
    Notifications.clearLastNotificationResponse();

    const received = Notifications.addNotificationReceivedListener((notification) => {
      logEvent('push', `masuk: ${notification.request.content.title ?? ''}`);
    });
    // >>> LIVE [REDIRECT] notif diketuk saat app terbuka atau background
    const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
      routeFromNotification(router, response, AppState.currentState === 'active' ? 'foreground' : 'background');
    });

    return () => {
      received.remove();
      tapped.remove();
    };
  }, [isLoading, signedIn, router]);

  if (mustUpdate) return <ForceUpdate />;

  return (
    <>
      {/* Latar di balik perpindahan layar ikut tema, supaya tidak berkedip. */}
      <ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: Senja.bg } }}>
        <Stack screenOptions={{ headerShown: false }}>
          {/* Masuk dan keluar akun = memudar, bukan bergeser. */}
          <Stack.Screen name="(auth)" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="pesanan/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="notifikasi" options={{ headerShown: false }} />
          <Stack.Screen name="admin" options={{ headerShown: false }} />
          <Stack.Screen name="order" options={{ headerShown: false }} />
          <Stack.Screen name="favorite" options={{ headerShown: false }} />
          <Stack.Screen name="kafe" options={{ headerShown: false }} />
          <Stack.Screen name="denah" options={{ headerShown: false }} />
          <Stack.Screen name="patungan" options={{ headerShown: false }} />
          <Stack.Screen name="reservasi" options={{ headerShown: false }} />
          <Stack.Screen name="bantuan" options={{ headerShown: false }} />
          <Stack.Screen name="pengaturan" options={{ headerShown: false }} />
          <Stack.Screen name="pindai" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" options={{ headerShown: false }} />
        </Stack>
      </ThemeProvider>

      <StatusBanner />
      <NotificationToast item={toast.latest} onClose={toast.clear} />
      <ConfirmHost />

      <Curtain on={isLoading || !profileReady} />
    </>
  );
}

export default function RootLayout() {
  return (
    <>
      <AnimatedSplashOverlay />
      <ConfigProvider>
        <AuthProvider>
          <PreferencesProvider>
            <CafeProvider>
              <ProductsProvider>
                <CartProvider>
                  <RouteGuard />
                </CartProvider>
              </ProductsProvider>
            </CafeProvider>
          </PreferencesProvider>
        </AuthProvider>
      </ConfigProvider>
    </>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  crash: { flex: 1, backgroundColor: Senja.bg },
  crashContent: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 },
  crashBox: { padding: 22, gap: 10 },
  crashTitle: { fontSize: 24, fontWeight: '900', color: Senja.ink },
  crashBody: { fontSize: 15, fontWeight: '600', color: Senja.ink, lineHeight: 21 },
  crashDetail: { fontSize: 12, color: Senja.inkSoft, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
  crashBtn: { paddingVertical: 14, alignItems: 'center' },
  crashBtnText: { fontSize: 17, fontWeight: '900', color: Senja.ink },
});
