import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthInput, AuthTabs, Reveal, SwapText } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import Bump from '@/components/bump';
import NameCup from '@/components/name-cup';
import PopIn from '@/components/pop-in';
import Rise from '@/components/rise';
import SunsetBackground from '@/components/sunset-background';
import { Text } from '@/components/text';
import ThemeToggle from '@/components/theme-toggle';
import { Btn, Notice } from '@/components/ui';
import { Fixed, Palette, SKY } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { useFadingColor } from '@/hooks/use-fading-color';
import { AuthField, AuthValues, checkAll, checkField, cleanNickname, cupName, FieldErrors, fieldsFor, NICKNAME_MAX, PASSWORD_MIN, problemOf } from '@/lib/auth-form';
import { supabase } from '@/lib/supabase';

// Pendaftaran publik selalu pelanggan; role staf diatur admin di Supabase.
const DEFAULT_ROLE = 'pelanggan';

type Shakes = Partial<Record<AuthField, number>>;
type InputRef = React.ComponentRef<typeof TextInput>;

export default function LoginScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { continueAsGuest } = useAuth();
  const phase = useDayPhase();
  // Mode gelap: langitnya sama dengan layar sambutan, berganti tiap waktu.
  const dark = useThemeMode() === 'dark';
  const sky = useFadingColor(SKY.dark[phase ?? 'sore'], !!phase);
  // HP pendek: sapaannya mengecil supaya tombol Masuk tetap terlihat tanpa menggulir.
  const short = useWindowDimensions().height < 720;
  const [registering, setRegistering] = useState(false);
  const [values, setValues] = useState<AuthValues>({ nickname: '', nama: '', email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [shakes, setShakes] = useState<Shakes>({});
  const [message, setMessage] = useState<{ text: string; ok?: boolean; toLogin?: boolean } | null>(null);
  const [busy, setBusy] = useState<'submit' | 'reset' | 'done' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const nicknameRef = useRef<InputRef>(null);
  const namaRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const focus = (field: AuthField) => ({ nickname: nicknameRef, nama: namaRef, email: emailRef, password: passwordRef })[field].current?.focus();

  const change = (field: AuthField) => (text: string) => {
    setValues((v) => ({ ...v, [field]: text }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setMessage(null);
  };
  // Diperiksa saat meninggalkan kolom yang sudah diisi; kolom kosong baru ditegur saat dikirim.
  const leave = (field: AuthField) => () => {
    if (values[field].trim()) setErrors((e) => ({ ...e, [field]: checkField(field, values[field], registering) ?? undefined }));
  };
  const reject = (found: FieldErrors) => {
    const wrong = fieldsFor(registering).filter((f) => found[f]);
    setErrors(found);
    setShakes((s) => ({ ...s, ...Object.fromEntries(wrong.map((f) => [f, (s[f] ?? 0) + 1])) }));
    if (wrong[0]) focus(wrong[0]);
  };
  const switchTo = (toRegister: boolean) => {
    if (toRegister === registering) return;
    setRegistering(toRegister);
    setErrors({});
    setMessage(null);
  };

  const fail = (error: unknown) => {
    const problem = problemOf(error);
    if (problem.field) reject({ [problem.field]: problem.text });
    else setMessage({ text: problem.text, toLogin: problem.registered });
  };

  const resetPassword = async () => {
    if (busy) return;
    const email = values.email.trim();
    const wrong = checkField('email', email, false);
    if (wrong) return reject({ email: email ? wrong : 'Isi emailmu dulu. Tautannya dikirim ke sana.' });
    setBusy('reset');
    setMessage(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      // Server sengaja tidak memberi tahu apakah emailnya terdaftar.
      setMessage({ ok: true, text: 'Kalau email itu terdaftar, tautan ganti kata sandi sudah dikirim. Cek juga folder spam.' });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (busy) return;
    const found = checkAll(values, registering);
    if (Object.keys(found).length > 0) return reject(found);
    const email = values.email.trim();
    const password = values.password.trim();
    setBusy('submit');
    setErrors({});
    setMessage(null);
    // Berhasil masuk: tombolnya tetap tercentang sampai halaman ini diganti.
    let entered = true;
    try {
      if (registering) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { nama: values.nama.trim(), nickname: cleanNickname(values.nickname), role: DEFAULT_ROLE } },
        });
        if (error) throw error;
        if (!data.session) {
          entered = false;
          setRegistering(false);
          setValues((v) => ({ ...v, password: '' }));
          setMessage({ ok: true, text: 'Akunmu sudah dibuat. Buka tautan yang kami kirim ke emailmu, lalu masuk di sini.' });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      entered = false;
      fail(error);
    } finally {
      setBusy(entered ? 'done' : null);
    }
  };

  const field = (name: AuthField) => ({
    value: values[name],
    onChangeText: change(name),
    onBlur: leave(name),
    error: errors[name],
    shake: shakes[name],
    editable: !busy,
  });
  const longEnough = values.password.trim().length >= PASSWORD_MIN;

  return (
    <SunsetBackground narrow>
      {dark && <Animated.View style={[StyleSheet.absoluteFill, sky]} />}
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.header}>
              <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.back} label="Kembali" onPress={() => (router.canGoBack() ? router.back() : router.replace('/intro'))}>
                <Ionicons name="chevron-back" size={24} color={Fixed.ink} />
              </Brutal>
              <ThemeToggle />
            </View>

            {/* Gelasnya berdiri di atas meja kasir; formulirnya adalah mejanya. */}
            <View style={styles.greeting}>
              <SwapText heading style={[styles.title, short && styles.titleShort]} text={registering ? 'Mau dipanggil siapa?' : 'Ngopi lagi, yuk'} />
              <View style={styles.cupRow}>
                <View style={styles.words}>
                  <SwapText style={styles.subtitle} text={registering ? 'Barista memanggil nama ini saat pesananmu siap.' : 'Stempel dan vouchermu masih tersimpan.'} />
                </View>
                {/* Gelasnya melonjak saat berganti Masuk/Daftar dan saat ada kabar. */}
                <Bump on={`${registering} ${message?.text ?? ''} ${busy === 'done'}`} style={styles.cup}>
                  <NameCup phase={phase} scale={short ? 0.85 : 1.3} name={cupName(values, registering)} placeholder={registering ? 'Namamu' : 'Punya siapa?'} />
                </Bump>
              </View>
            </View>

            <SafeAreaView style={styles.counter} edges={['bottom']}>
              <Rise index={0}><AuthTabs labels={['Masuk', 'Daftar']} index={registering ? 1 : 0} disabled={!!busy} onChange={(i) => switchTo(i === 1)} /></Rise>

              <Reveal open={registering}>
                <AuthInput ref={nicknameRef} label="Nama panggilan" placeholder="Contoh: Rara" {...field('nickname')} maxLength={NICKNAME_MAX} autoCapitalize="words" autoCorrect={false} autoComplete="name-given" textContentType="nickname" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => focus('nama')} />
                <AuthInput ref={namaRef} label="Nama lengkap" {...field('nama')} autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => focus('email')} />
              </Reveal>

              <Rise index={1}><AuthInput ref={emailRef} label="Email" placeholder="nama@email.com" {...field('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => focus('password')} /></Rise>

              <Rise index={2}><AuthInput
                ref={passwordRef}
                label="Kata sandi"
                {...field('password')}
                helper={registering ? (longEnough ? 'Panjangnya sudah pas.' : 'Minimal 6 karakter') : undefined}
                helperDone={longEnough}
                labelRight={!registering && (
                  <Pressable onPress={resetPassword} disabled={!!busy} hitSlop={14} accessibilityRole="button">
                    <Text style={styles.link}>{busy === 'reset' ? 'Mengirim tautan…' : 'Lupa kata sandi?'}</Text>
                  </Pressable>
                )}
                trailing={
                  <Pressable style={styles.eye} onPress={() => setShowPassword((v) => !v)} accessibilityRole="button" accessibilityLabel={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color={Senja.ink} />
                  </Pressable>
                }
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={registering ? 'new-password' : 'current-password'}
                textContentType={registering ? 'newPassword' : 'password'}
                returnKeyType="go"
                onSubmitEditing={submit}
              /></Rise>

              {message && (
                <View style={{ marginTop: 8 }}>
                  <Notice text={message.text} ok={message.ok} />
                  {message.toLogin && <Btn title="Masuk pakai email ini" small bg={Senja.cream} onPress={() => { switchTo(false); focus('password'); }} />}
                </View>
              )}

              <Rise index={3}><Brutal bg={Fixed.orange} style={styles.submit} innerStyle={styles.submitInner} label={registering ? 'Daftar' : 'Masuk'} disabled={!!busy && busy !== 'done'} onPress={submit}>
                {busy === 'submit' && <ActivityIndicator color={Fixed.ink} />}
                {busy === 'done' && <PopIn on><Ionicons name="checkmark-circle" size={24} color={Fixed.ink} /></PopIn>}
                <SwapText style={styles.submitText} text={busy === 'done' ? 'Selamat datang!' : busy === 'submit' ? (registering ? 'Membuat akun…' : 'Memeriksa…') : registering ? 'Daftar' : 'Masuk'} />
              </Brutal></Rise>

              <Rise key={registering ? 'daftar' : 'masuk'} index={registering ? 0 : 4}>{registering ? (
                <Text style={styles.terms}>Dengan mendaftar, kamu menyetujui Syarat & Ketentuan serta Kebijakan Privasi Siko Kopi.</Text>
              ) : (
                <Pressable style={styles.guest} accessibilityRole="button" onPress={() => { continueAsGuest(); router.replace('/'); }}>
                  <Text style={styles.link}>Lihat menu dulu tanpa daftar</Text>
                </Pressable>
              )}</Rise>
            </SafeAreaView>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  greeting: { flexGrow: 1, justifyContent: 'space-between', gap: 4, paddingHorizontal: 20, paddingTop: 20 },
  title: { fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -1, color: Senja.title },
  titleShort: { fontSize: 28, lineHeight: 32 },
  cupRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  cup: { transformOrigin: 'bottom' },
  words: { flex: 1, paddingBottom: 20 },
  subtitle: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.inkSoft },
  counter: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20, borderTopWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream },
  link: { fontSize: 14, lineHeight: 20, fontWeight: '800', color: Senja.ink, textDecorationLine: 'underline' },
  eye: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  submit: { marginTop: 20 },
  submitInner: { flexDirection: 'row', gap: 10, height: 56, alignItems: 'center', justifyContent: 'center' },
  submitText: { fontSize: 18, fontWeight: '900', color: Fixed.ink },
  guest: { alignSelf: 'center', minHeight: 48, marginTop: 8, justifyContent: 'center' },
  terms: { marginTop: 16, fontSize: 13, lineHeight: 18, fontWeight: '600', color: Senja.inkSoft, textAlign: 'center' },
});
