import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import BellButton from '@/components/bell-button';
import DrawerCabinet, { Drawer } from '@/components/drawer-cabinet';
import Polaroid from '@/components/polaroid';
import Rise from '@/components/rise';
import SubPage from '@/components/sub-page';
import { Text } from '@/components/text';
import ThemeToggle from '@/components/theme-toggle';
import { Btn, Notice } from '@/components/ui';
import { Fixed } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useCart } from '@/context/cart-context';
import { usePreferences } from '@/context/preferences-context';
import { useAccount } from '@/hooks/use-account';
import { describeStatus } from '@/lib/cafe-status';
import { routes } from '@/lib/routes';

// Profil pelanggan: siapa kamu di dinding, sisanya di laci. Pesanan punya tab sendiri.
export default function UserScreen() {
  const { user, profile } = useAuth();
  const { name, uploading, signingOut, msg, changePhoto, signOut } = useAccount();
  const { favorites } = useCart();
  const { saved } = usePreferences();
  const { status } = useCafe();
  const kept = favorites.length + saved.length;

  const drawers: Drawer[] = [
    { title: 'Favorit', hint: kept ? `${kept} tersimpan` : 'Belum ada isinya', icon: 'heart', bg: 'pink', to: routes.favorites },
    { title: 'Patungan', hint: 'Bayarnya dibagi', icon: 'people', bg: 'lilac', to: routes.group },
    { title: 'Reservasi', hint: 'Pesan tempat duduk', icon: 'calendar', bg: 'yellow', to: routes.reservation },
    { title: 'Info kafe', hint: status ? describeStatus(status, Date.now()).title : 'Jam dan lokasi', icon: 'storefront', bg: 'orange', to: routes.cafe },
    { title: 'Pengaturan', hint: 'Selera dan bahasa', icon: 'options', bg: 'peach', to: routes.settings },
    { title: 'Bantuan', hint: 'Tanya atau lapor', icon: 'chatbubbles', bg: 'lilac', to: routes.help },
  ];

  return (
    <SubPage
      tab
      title="Profil"
      right={<View style={styles.right}><ThemeToggle /><BellButton /></View>}
      wall={
        <View style={styles.who}>
          <Polaroid name={user ? name : ''} uri={profile?.avatar_url} uploading={uploading} onPress={user ? changePhoto : undefined} />
          <View style={{ flex: 1 }}>
            <Rise key={user?.id ?? 'tamu'} index={1}>
              {user ? (
                <>
                  <Text raw style={styles.name} numberOfLines={2} adjustsFontSizeToFit>{name}</Text>
                  {user.email && <Text raw style={styles.email} numberOfLines={1} ellipsizeMode="middle">{user.email}</Text>}
                  <Btn title="Keluar" label="Keluar dari akun" icon="log-out-outline" small bg={Fixed.field} style={styles.button} busy={signingOut} onPress={signOut} />
                </>
              ) : (
                <>
                  <Text style={styles.name}>Belum masuk</Text>
                  <Text style={styles.email}>Masuk untuk memesan dan mengumpulkan stempel.</Text>
                  <Btn title="Masuk" style={styles.button} onPress={() => router.push('/login')} />
                </>
              )}
            </Rise>
          </View>
        </View>
      }>
      {msg && <View style={{ marginTop: 10, marginBottom: -14 }}><Notice text={msg.text} ok={msg.ok} /></View>}
      <DrawerCabinet drawers={drawers} />
    </SubPage>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingLeft: 4 },
  name: { fontSize: 30, lineHeight: 35, fontWeight: '900', letterSpacing: -0.6, color: Fixed.ink },
  email: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Fixed.ink },
  button: { alignSelf: 'flex-start', marginTop: 14 },
});
