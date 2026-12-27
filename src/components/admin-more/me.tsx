import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Apron from '@/components/admin-more/apron';
import { Text } from '@/components/text';
import { Btn, Notice } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { ThemeScope, useStyles } from '@/context/theme';
import { useAccount } from '@/hooks/use-account';

// Dinding belakang bar: celemekmu, lengkap dengan foto dan nama. Celemeknya diketuk = ganti foto.
export default function Me() {
  const styles = useStyles(makeStyles);
  const { profile, isOwner } = useAuth();
  const { name, uploading, signingOut, msg, changePhoto, signOut } = useAccount();
  return (
    <View>
      <View style={styles.wall}>
        <Pressable onPress={changePhoto} disabled={uploading} accessibilityRole="button" accessibilityLabel={profile?.avatar_url ? 'Ganti foto profil' : 'Pasang foto profil'} style={({ pressed }) => pressed && { opacity: 0.8 }}>
          <Apron tag color={isOwner ? Fixed.yellow : Fixed.lilac} name={name} uri={profile?.avatar_url} busy={uploading} />
          <View style={styles.camera} pointerEvents="none"><Ionicons name="camera" size={15} color={Fixed.ink} /></View>
        </Pressable>
        <View style={styles.side}>
          <Text raw style={styles.name} numberOfLines={2}>{name}</Text>
          <Text style={styles.role}>{isOwner ? 'Owner. Semua kunci ada di kamu.' : 'Staff. Kunci lainnya dipegang owner.'}</Text>
          <ThemeScope mode="light"><Btn title="Keluar" icon="log-out-outline" small bg={Fixed.field} busy={signingOut} label="Keluar dari akun" style={styles.out} onPress={signOut} /></ThemeScope>
        </View>
      </View>
      {msg && <Notice text={msg.text} ok={msg.ok} />}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wall: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.peach },
  camera: { position: 'absolute', left: 89, top: 80, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Fixed.ink, backgroundColor: Fixed.orange },
  side: { flex: 1 },
  name: { fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -0.5, color: Fixed.ink },
  role: { marginTop: 3, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Fixed.ink },
  out: { alignSelf: 'flex-start', marginTop: 12 },
});
