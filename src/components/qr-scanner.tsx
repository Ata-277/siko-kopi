import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { Btn } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed } from '@/constants/senja';
import { useT } from '@/context/language';

const web = Platform.OS === 'web';
// Kode yang salah dibaca kamera berkali-kali per detik; cukup ditegur sekali per jeda ini.
const REPEAT_MS = 2500;

// Kamera pemindai QR. onScan mengembalikan true kalau isinya dikenali (pemindaian berhenti).
export default function QrScanner({ onScan, height = 300 }: { onScan: (text: string) => boolean; height?: number }) {
  const t = useT();
  const [permission, request, check] = useCameraPermissions();
  const [broken, setBroken] = useState(false);
  const [torch, setTorch] = useState(false);
  const done = useRef(false);
  // Kamera di web terus memakai fungsi dari render pertama; lewat ref, yang dipanggil selalu yang terbaru.
  const latest = useRef(onScan);
  useEffect(() => { latest.current = onScan; }, [onScan]);
  const refused = useRef(0);
  const shake = useSharedValue(0);
  const grip = useSharedValue(1.3);

  // Izin bisa baru dinyalakan di pengaturan HP: cek lagi begitu aplikasinya dibuka kembali.
  const waiting = !!permission && !permission.granted;
  useEffect(() => {
    if (!waiting) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [waiting, check]);

  // Bidikan mengerut ke tempatnya, lalu bernapas pelan selama kamera masih mencari.
  const looking = !!permission?.granted && !broken;
  useEffect(() => {
    if (!looking) return;
    const breathe = withRepeat(withTiming(0.95, { duration: 1100, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
    grip.value = withSequence(withSpring(1, Motion.springSoft), withDelay(300, breathe, Motion.reduceMotion));
    return () => cancelAnimation(grip);
  }, [looking, grip]);

  const read = (text: string) => {
    if (done.current || Date.now() - refused.current < REPEAT_MS) return;
    if (latest.current(text)) {
      done.current = true;
      grip.value = withSpring(0.82, Motion.springSoft);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    refused.current = Date.now();
    const leg = (to: number, duration: number) => withTiming(to, { duration, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion });
    shake.value = withSequence(leg(6, 80), leg(-6, 80), leg(4, 60), leg(0, 60));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };
  const eyes = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { scale: grip.value }] }));

  // Browser selalu menjawab "boleh tanya lagi", padahal izin yang sudah ditolak tidak akan ditanyakan lagi.
  const blocked = web ? permission?.status === 'denied' : !permission?.canAskAgain;
  const help = broken
    ? { title: 'Kameranya nggak mau nyala', text: 'Tutup aplikasi lain yang memakai kamera, lalu coba lagi.', button: 'Coba lagi', act: () => setBroken(false) }
    : permission && !permission.granted
      ? !blocked
        ? { title: 'Boleh pakai kamera?', text: 'Hanya untuk membaca kode QR. Nggak ada foto yang disimpan.', button: 'Izinkan kamera', act: request }
        : { title: 'Izin kameranya mati', text: web ? 'Nyalakan kamera di pengaturan browser, lalu muat ulang.' : 'Buka pengaturan HP, lalu nyalakan Kamera untuk Siko Kopi.', button: web ? null : 'Buka pengaturan', act: () => Linking.openSettings() }
      : null;

  return (
    <View style={[styles.window, { height }]}>
      {help ? (
        <View style={styles.help}>
          <Text style={styles.helpTitle}>{help.title}</Text>
          <Text style={styles.helpText}>{help.text}</Text>
          {help.button && <Btn title={help.button} style={styles.helpButton} onPress={() => help.act()} />}
        </View>
      ) : (
        permission && (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => read(data)}
              onMountError={() => setBroken(true)}
            />
            {/* Tiga kotak sudut yang ada di semua kode QR: tinggal disamakan dengan yang di stiker. */}
            <Animated.View pointerEvents="none" style={[styles.eyes, eyes]}>
              <Eye style={{ top: 0, left: 0 }} />
              <Eye style={{ top: 0, right: 0 }} />
              <Eye style={{ bottom: 0, left: 0 }} />
            </Animated.View>
            {!web && (
              <Pressable
                style={[styles.torch, torch && { backgroundColor: Fixed.yellow }]}
                hitSlop={6}
                onPress={() => setTorch((on) => !on)}
                accessibilityRole="switch"
                aria-checked={torch}
                accessibilityLabel={t('Senter')}>
                <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={20} color={torch ? Fixed.ink : Fixed.cream} />
              </Pressable>
            )}
          </>
        )
      )}
    </View>
  );
}

function Eye({ style }: { style: object }) {
  return <View style={[styles.eye, style]}><View style={styles.pupil} /></View>;
}

const styles = StyleSheet.create({
  window: { borderRadius: 10, borderWidth: 3, borderColor: Fixed.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.purple },
  eyes: { width: 160, height: 160 },
  eye: { position: 'absolute', width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: Fixed.yellow },
  pupil: { width: 16, height: 16, backgroundColor: Fixed.yellow },
  torch: { position: 'absolute', right: 8, bottom: 8, width: 44, height: 44, borderRadius: 10, borderWidth: 2, borderColor: Fixed.cream, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30, 16, 36, 0.7)' },
  help: { alignSelf: 'stretch', paddingHorizontal: 18 },
  helpTitle: { fontSize: 19, lineHeight: 24, fontWeight: '900', color: Fixed.cream },
  helpText: { marginTop: 3, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Fixed.cream },
  helpButton: { marginTop: 14, marginRight: 4 },
});
