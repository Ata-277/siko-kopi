import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import SunsetBackground from '@/components/sunset-background';
import { supabase } from '@/lib/supabase';

type Role = 'pelanggan' | 'barista' | 'bos';
const ROLES: Role[] = ['pelanggan', 'barista', 'bos'];
const CALLSIGN_PATTERN = /^[a-zA-Z0-9_]{3,15}$/;

interface Message {
  type: 'error' | 'info';
  text: string;
}

// Ubah pesan error Supabase menjadi bahasa yang mudah dipahami
const translateError = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : '';

  if (raw.includes('Invalid login credentials')) return 'Email atau kata sandi salah';
  if (raw.includes('already registered')) return 'Email ini sudah terdaftar';
  if (raw.includes('Email not confirmed')) return 'Email belum dikonfirmasi';
  if (raw.includes('at least 6 characters')) return 'Kata sandi minimal 6 karakter';
  if (raw.includes('invalid format') || raw.includes('Unable to validate email')) {
    return 'Format email tidak valid';
  }
  if (raw.includes('Signups not allowed')) return 'Pendaftaran sedang ditutup';
  if (raw.includes('rate limit')) return 'Terlalu banyak percobaan, tunggu sebentar';
  if (raw.includes('Failed to fetch') || raw.includes('Network request failed')) {
    return 'Tidak ada koneksi internet';
  }
  return 'Gagal, coba lagi';
};

export default function LoginScreen() {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [nama, setNama] = useState<string>('');
  const [callsign, setCallsign] = useState<string>('');
  const [role, setRole] = useState<Role>('pelanggan');
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<Message | null>(null);

  const switchMode = () => {
    setIsRegistering((prev) => !prev);
    setMessage(null);
  };

  const handleAuth = async () => {
    if (loading) return; // cegah kirim dua kali

    // Bersihkan spasi yang sering ikut terketik dari autocomplete keyboard
    const cleanEmail = email.trim();
    const cleanNama = nama.trim();
    const cleanCallsign = callsign.trim();
    const cleanPassword = password.trim();

    if (cleanEmail === '' || cleanPassword === '') {
      setMessage({ type: 'error', text: 'Email dan kata sandi wajib diisi' });
      return;
    }
    if (isRegistering && cleanNama === '') {
      setMessage({ type: 'error', text: 'Nama wajib diisi' });
      return;
    }
    if (isRegistering && cleanCallsign === '') {
      setMessage({ type: 'error', text: 'Callsign wajib diisi' });
      return;
    }
    if (isRegistering && !CALLSIGN_PATTERN.test(cleanCallsign)) {
      setMessage({ type: 'error', text: 'Callsign 3-15 karakter: huruf, angka, atau _' });
      return;
    }
    if (isRegistering && !ROLES.includes(role)) {
      setMessage({ type: 'error', text: 'Pilih role yang valid' });
      return;
    }
    if (isRegistering && cleanPassword.length < 6) {
      setMessage({ type: 'error', text: 'Kata sandi minimal 6 karakter' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      if (isRegistering) {
        // Daftar: nama disimpan sebagai metadata pengguna
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password : cleanPassword,
          // Custom user metadata: tersimpan di user.user_metadata
          options: { data: { nama: cleanNama, callsign: cleanCallsign, role } },
        });
        if (error) throw error;

        // Kalau konfirmasi email aktif, sesi belum ada sampai email dikonfirmasi
        if (!data.session) {
          setMessage({
            type: 'info',
            text: 'Akun dibuat. Cek email untuk konfirmasi, lalu masuk.',
          });
          setIsRegistering(false);
          setPassword('');
        }
        // Kalau sesi sudah ada, penjaga rute di _layout langsung membuka beranda
      } else {
        // Masuk: setelah berhasil, onAuthStateChange memperbarui AuthContext
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPassword,
        });
        if (error) throw error;
      }
    } catch (error) {
      setMessage({ type: 'error', text: translateError(error) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SunsetBackground narrow>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Image source={require('../../../assets/images/logo.png')} style={styles.logoImage} />
            <Text style={styles.logo}>Siko Kopi</Text>
            <Text style={styles.subtitle}>
              {isRegistering ? 'Buat akun baru' : 'Masuk ke akunmu'}
            </Text>

            <View style={styles.card}>
              <Text style={styles.title}>{isRegistering ? 'Daftar' : 'Masuk'}</Text>

              {isRegistering && (
                <View style={styles.field}>
                  <Text style={styles.label}>Nama</Text>
                  <TextInput
                    style={styles.input}
                    value={nama}
                    onChangeText={setNama}
                    placeholder="Nama"
                    placeholderTextColor="#9A8CA0"
                    autoCapitalize="words"
                    editable={!loading}
                  />
                </View>
              )}

              {isRegistering && (
                <View style={styles.field}>
                  <Text style={styles.label}>Callsign</Text>
                  <TextInput
                    style={styles.input}
                    value={callsign}
                    onChangeText={setCallsign}
                    placeholder="contoh: kopi_lover"
                    placeholderTextColor="#9A8CA0"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!loading}
                  />
                </View>
              )}

              {isRegistering && (
                <View style={styles.field}>
                  <Text style={styles.label}>Role</Text>
                  <View style={styles.roleRow}>
                    {ROLES.map((r) => (
                      <Pressable
                        key={r}
                        onPress={() => setRole(r)}
                        disabled={loading}
                        style={[styles.roleChip, role === r && styles.roleChipActive]}
                      >
                        <Text style={styles.roleText}>{r}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.field}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nama@email.com"
                  placeholderTextColor="#9A8CA0"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Kata sandi</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimal 6 karakter"
                  placeholderTextColor="#9A8CA0"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                  onSubmitEditing={handleAuth}
                />
              </View>

              {message && (
                <View style={[styles.message, message.type === 'error' ? styles.messageError : styles.messageInfo]}>
                  <Text style={styles.messageText}>{message.text}</Text>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.submitButton,
                  { opacity: loading ? 0.7 : pressed ? 0.85 : 1 },
                ]}
                onPress={handleAuth}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#1E1024" />
                ) : (
                  <Text style={styles.submitText}>{isRegistering ? 'Daftar' : 'Masuk'}</Text>
                )}
              </Pressable>

              <Pressable onPress={switchMode} disabled={loading} hitSlop={8}>
                <Text style={styles.switchText}>
                  {isRegistering ? 'Sudah punya akun? ' : 'Belum punya akun? '}
                  <Text style={styles.switchLink}>{isRegistering ? 'Masuk' : 'Daftar'}</Text>
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const styles = StyleSheet.create({
  roleRow: { flexDirection: 'row', gap: 8 },
  roleChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#9A8CA0',
    alignItems: 'center',
  },
  roleChipActive: { backgroundColor: '#F4B860', borderColor: '#F4B860' },
  roleText: { color: '#1E1024', fontWeight: '600', textTransform: 'capitalize' },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },

  logoImage: { width: 120, height: 120, alignSelf: 'center', resizeMode: 'contain', marginBottom: 4 },
  logo: { fontSize: 40, fontWeight: '900', color: '#1E1024', textAlign: 'center' },
  subtitle: {
    fontSize: 14,
    color: '#5A4A60',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 24,
  },

  card: { width: '100%', maxWidth: 480, alignSelf: 'center', borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    backgroundColor: '#FFD23F',
    borderRadius: 10,
    padding: 20,
  },
  title: { fontSize: 22, fontWeight: '900', color: '#1E1024', marginBottom: 16 },

  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', color: '#1E1024', marginBottom: 6 },
  input: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    height: 48,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#1E1024',
    backgroundColor: '#FFF1DC',
  },

  message: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 }, padding: 12, borderRadius: 12, marginBottom: 14 },
  messageError: { backgroundColor: '#FF6B9A' },
  messageInfo: { backgroundColor: '#B69CFF' },
  messageText: { fontSize: 13, color: '#1E1024' },

  submitButton: { borderWidth: 3, borderColor: '#1E1024', shadowColor: '#1E1024', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 4, height: 4 },
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FF7A3D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#1E1024', fontWeight: '900', fontSize: 15 },

  switchText: { textAlign: 'center', marginTop: 16, fontSize: 13, color: '#5A4A60' },
  switchLink: { color: '#1E1024', fontWeight: '900', textDecorationLine: 'underline' },
});
