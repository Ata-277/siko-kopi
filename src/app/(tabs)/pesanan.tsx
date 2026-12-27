import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import BellButton from '@/components/bell-button';
import BrightWall from '@/components/bright-wall';
import NameCup from '@/components/name-cup';
import OrderSpike from '@/components/order-spike';
import TicketRail, { Paper } from '@/components/order-ticket';
import SunsetBackground from '@/components/sunset-background';
import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { usePalette, useStyles } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useReorder } from '@/hooks/use-reorder';
import type { DayPhase } from '@/lib/day-phase';
import { isRunning } from '@/lib/order-workflow';
import { routes } from '@/lib/routes';

// Pesanan yang berjalan tergantung di rel bar, yang sudah lewat di paku struk. Pelanggan hanya bisa melihat.
export default function OrdersScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { user, profile } = useAuth();
  const { orders, ordersState, reloadOrders } = useCart();
  const reorder = useReorder();
  const [refreshing, setRefreshing] = useState(false);
  const phase = useDayPhase();
  const cup = { name: profile?.nickname?.trim() || profile?.full_name?.trim().split(/\s+/)[0] || 'Siko Kopi', phase };

  useFocusEffect(
    useCallback(() => {
      reloadOrders();
    }, [reloadOrders]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await reloadOrders();
    setRefreshing(false);
  };

  // Batasnya sama dengan angka di bar navigasi: pesanan lama yang lupa ditutup kafe masuk riwayat.
  const time = Date.now();
  const active = orders.filter((o) => isRunning(o, time));
  const past = orders.filter((o) => !isRunning(o, time));
  const waiting = !!user && ordersState === 'loading' && orders.length === 0;
  const failed = !!user && ordersState === 'failed' && orders.length === 0;

  return (
    <SunsetBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1 }}
          refreshControl={user ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Pesanan</Text>
            <BellButton />
          </View>

          {/* Struk yang sedang jatuh ke rel tidak boleh menutupi judul. */}
          <BrightWall>
            <TicketRail orders={active}>
              {waiting ? (
                <Waiting />
              ) : !user ? (
                <Empty cup={cup} title="Struk pesananmu ada di sini" text="Masuk dulu untuk memesan dan melihat riwayatnya." action="Masuk" onPress={() => router.push('/login')} />
              ) : failed ? (
                <Empty cup={cup} title="Pesananmu belum bisa dimuat" text="Cek internetmu, lalu coba lagi." action="Coba lagi" onPress={refresh} />
              ) : (
                <Empty cup={cup} title="Belum ada yang dibuat" text="Begitu kamu pesan, struknya tergantung di sini." action="Lihat menu" onPress={() => router.navigate(routes.menu)} />
              )}
            </TicketRail>
          </BrightWall>

          <View style={styles.sheet}>
            {user && !waiting && !failed && (
              <>
                <Text style={styles.section} accessibilityRole="header">Riwayat</Text>
                {past.length > 0 ? <OrderSpike orders={past} onReorder={reorder} /> : <Text style={styles.hint}>Pesanan yang sudah selesai terkumpul di sini.</Text>}
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

function Waiting() {
  const { ink } = usePalette();
  return <ActivityIndicator size="large" color={ink} style={{ marginTop: 48, marginBottom: 32 }} />;
}

// Struk kosong di rel, dan gelas pelanggan yang menunggu diisi di atas meja.
function Empty({ cup, title, text, action, onPress }: { cup: { name: string; phase: DayPhase | null }; title: string; text: string; action: string; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.scene}>
      <Paper style={styles.blank}>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.hint}>{text}</Text>
        <Btn title={action} onPress={onPress} style={{ marginTop: 14, marginBottom: 8 }} />
      </Paper>
      <NameCup rise scale={0.86} name={cup.name} phase={cup.phase} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 75, paddingLeft: 16, paddingRight: 19, paddingTop: 14, paddingBottom: 14 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '900', letterSpacing: -0.6, color: Senja.ink },
  sheet: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 28, borderTopWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  section: { marginTop: 22, marginBottom: 8, fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4, color: Senja.ink },
  scene: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 },
  blank: { flex: 1, maxWidth: 340, marginBottom: 24 },
  emptyTitle: { fontSize: 21, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Senja.ink },
  hint: { marginTop: 2, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
});
