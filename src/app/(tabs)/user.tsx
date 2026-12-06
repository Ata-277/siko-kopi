import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import SunsetBackground from '@/components/sunset-background';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { formatRupiah } from '@/data/products';
import { supabase } from '@/lib/supabase';

export default function UserScreen() {
  const { orders } = useCart();
  const { user } = useAuth();
  const [signingOut, setSigningOut] = useState<boolean>(false);
  const router = useRouter();

  // Metadata custom dari Sign Up (callsign & role)
  const callsign = user?.user_metadata?.callsign as string | undefined;
  const role = (user?.user_metadata?.role as string | undefined) ?? 'pelanggan';
  const isBos = role === 'bos';

  // Nama dari metadata saat daftar; kalau kosong pakai bagian depan email
  const displayName: string =
    (user?.user_metadata?.nama as string | undefined) ?? user?.email?.split('@')[0] ?? 'Pelanggan';

  // Keluar: sesi dihapus dari Supabase dan SecureStore, lalu penjaga rute
  // mengarahkan kembali ke halaman login
  const handleSignOut = async () => {
    setSigningOut(true);
    const { error } = await supabase.auth.signOut();
    if (error) {
      Alert.alert('Gagal keluar', 'Coba lagi');
      setSigningOut(false);
    }
  };

  let totalSpent = 0;
  for (const order of orders) {
    totalSpent += order.total;
  }

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {/* Profil sederhana */}
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={36} color="#1E1024" />
            </View>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.badgeRow}>
              {callsign && <Text style={styles.badge}>@{callsign}</Text>}
              <Text style={[styles.badge, isBos && styles.badgeBos]}>
                {isBos ? '👑 BOS' : role === 'barista' ? '☕ Barista' : '🙂 Pelanggan'}
              </Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{orders.length}</Text>
                <Text style={styles.statLabel}>Pesanan</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatRupiah(totalSpent)}</Text>
                <Text style={styles.statLabel}>Total belanja</Text>
              </View>
            </View>
          </View>

          {/* Panel khusus role bos */}
          {isBos && (
            <View style={styles.bosPanel}>
              <Text style={styles.bosTitle}>👑 Panel Bos</Text>
              <Text style={styles.bosText}>Halo Bos {callsign ?? displayName}, ringkasan kedai hari ini:</Text>
              <Text style={styles.bosText}>• Pesanan tercatat: {orders.length}</Text>
              <Text style={styles.bosText}>• Omzet: {formatRupiah(totalSpent)}</Text>
              <Text style={styles.bosText}>
                • Rata-rata per pesanan: {formatRupiah(orders.length ? Math.round(totalSpent / orders.length) : 0)}
              </Text>
              <Text style={styles.bosText}>• Tugas: cek stok biji kopi, foto menu baru, upload laporan</Text>
            </View>
          )}

          <Pressable
            style={({ pressed }) => [styles.deviceButton, { opacity: pressed ? 0.8 : 1 }]}
            onPress={() => router.push('/device')}
          >
            <Ionicons name="phone-portrait-outline" size={18} color="#1E1024" />
            <Text style={styles.signOutText}>
              {isBos ? 'Foto Menu & Upload Laporan' : 'Lokasi, Kamera & Dokumen'}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.signOutButton, { opacity: signingOut ? 0.6 : pressed ? 0.8 : 1 }]}
            onPress={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? (
              <ActivityIndicator color="#1E1024" />
            ) : (
              <>
                <Ionicons name="log-out-outline" size={18} color="#1E1024" />
                <Text style={styles.signOutText}>Keluar</Text>
              </>
            )}
          </Pressable>

          {/* Riwayat pesanan */}
          <Text style={styles.sectionTitle}>Pesanan sebelumnya</Text>
          {orders.map((order) => (
            <View key={order.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.date}>{order.date}</Text>
                <Text style={styles.status}>Selesai</Text>
              </View>
              <Text style={styles.summary}>{order.summary}</Text>
              <Text style={styles.total}>{formatRupiah(order.total)}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 20, paddingBottom: 100 },

  profile: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    alignItems: 'center',
    backgroundColor: '#FFD23F',
    borderRadius: 10,
    padding: 20,
  },
  avatar: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FF7A3D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 20, fontWeight: '900', color: '#1E1024', marginTop: 10 },
  email: { fontSize: 13, color: '#5A4A60', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 12, marginTop: 16, alignSelf: 'stretch' },
  stat: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 }, flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: '#FFF1DC' },
  statValue: { fontSize: 16, fontWeight: '900', color: '#1E1024' },
  statLabel: { fontSize: 11, color: '#5A4A60', marginTop: 2 },

  signOutButton: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 }, backgroundColor: '#FF6B9A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    marginTop: 16,
    borderRadius: 10,
  },
  badgeRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  badge: { fontSize: 12, fontWeight: '900', color: '#1E1024', backgroundColor: '#FFF1DC', paddingHorizontal: 8, paddingVertical: 2, borderWidth: 2, borderColor: '#1E1024', borderRadius: 6, overflow: 'hidden' },
  badgeBos: { backgroundColor: '#FF7A3D' },
  bosPanel: { borderWidth: 3, borderColor: '#1E1024', borderRadius: 10, backgroundColor: '#B69CFF', padding: 14, marginTop: 16, gap: 4 },
  bosTitle: { fontSize: 16, fontWeight: '900', color: '#1E1024' },
  bosText: { fontSize: 13, color: '#1E1024' },
  deviceButton: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 }, backgroundColor: '#FFD23F', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, marginTop: 16, borderRadius: 10 },
  signOutText: { color: '#1E1024', fontWeight: '700', fontSize: 15 },

  sectionTitle: { fontSize: 18, fontWeight: '900', color: '#1E1024', marginTop: 24, marginBottom: 12 },
  card: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    backgroundColor: '#FFF1DC',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
  date: { fontSize: 13, fontWeight: '700', color: '#1E1024' },
  status: { fontSize: 12, fontWeight: '900', color: '#1E1024', backgroundColor: '#B69CFF', paddingHorizontal: 6, borderWidth: 2, borderColor: '#1E1024', borderRadius: 6 },
  summary: { fontSize: 13, color: '#5A4A60', marginTop: 6 },
  total: { fontSize: 16, fontWeight: '900', color: '#1E1024', marginTop: 6 },
});