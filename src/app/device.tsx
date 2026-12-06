// ============================================================
// TABLE OF CONTENTS
// 1.1 Import Section
// 1.2 Export Default Function
//     2.1 State Section
//     2.2 Function Section
//         3.1 getLocation   (expo-location)
//         3.2 pickDocument  (expo-document-picker)
//         3.3 toggleCamera / takePhoto (expo-camera)
//     2.3 Main Render Section
//         4.1 Lokasi & jarak ke kedai
//         4.2 Kamera (izin, preview, ganti depan/belakang)
//         4.3 Dokumen (nama, ukuran, MIME, URI)
// 1.3 Stylesheet Section
// Library tambahan di luar modul:
//   - expo-local-authentication (sidik jari saat checkout, di order.tsx)
//   - expo-haptics (getaran saat tombol ditekan)
// ============================================================

// 1.1 IMPORT SECTION
import { Ionicons } from '@expo/vector-icons';
import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import SunsetBackground from '@/components/sunset-background';

// Titik kedai Siko Kopi (UMM Malang)
const KEDAI = { latitude: -7.9213, longitude: 112.5996 };

// Rumus haversine: jarak dua koordinat dalam km
const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// 1.2 EXPORT DEFAULT FUNCTION
export default function DeviceScreen() {
  const router = useRouter();

  // 2.1 STATE SECTION
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [document, setDocument] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [cameraOn, setCameraOn] = useState<boolean>(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const cameraRef = useRef<CameraView>(null);

  // 2.2 FUNCTION SECTION
  // 3.1 Minta izin lokasi, lalu ambil posisi sekarang
  const getLocation = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Izin ditolak', 'Aktifkan izin lokasi di pengaturan HP');
      return;
    }
    const current = await Location.getCurrentPositionAsync({});
    setLocation(current);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  // 3.2 Pilih file; tidak butuh izin. Cek canceled dulu sebelum ambil assets[0]
  const pickDocument = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const result = await DocumentPicker.getDocumentAsync({});
    if (!result.canceled) {
      setDocument(result.assets[0]);
    }
  };

  // 3.3 Ganti kamera depan/belakang dan ambil foto
  const toggleCamera = () => {
    Haptics.selectionAsync();
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const takePhoto = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const photo = await cameraRef.current?.takePictureAsync();
    if (photo) {
      setPhotoUri(photo.uri);
      setCameraOn(false);
    }
  };

  const jarak = location
    ? distanceKm(location.coords.latitude, location.coords.longitude, KEDAI.latitude, KEDAI.longitude)
    : null;

  // 2.3 MAIN RENDER SECTION
  return (
    <SunsetBackground narrow>
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <Pressable onPress={() => router.back()} style={styles.back} hitSlop={8}>
            <Ionicons name="arrow-back" size={22} color="#1E1024" />
            <Text style={styles.backText}>Kembali</Text>
          </Pressable>
          <Text style={styles.title}>Fitur Perangkat</Text>

          {/* 4.1 LOKASI */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📍 Jarak ke Kedai</Text>
            <Pressable style={styles.button} onPress={getLocation}>
              <Text style={styles.buttonText}>Ambil Lokasi</Text>
            </Pressable>
            {location && (
              <View>
                <Text style={styles.info}>Latitude: {location.coords.latitude}</Text>
                <Text style={styles.info}>Longitude: {location.coords.longitude}</Text>
                <Text style={styles.info}>Accuracy: {location.coords.accuracy} m</Text>
                <Text style={styles.highlight}>
                  {jarak !== null && jarak < 1
                    ? `Kamu dekat kedai (${(jarak * 1000).toFixed(0)} m), mampir yuk!`
                    : `Jarak ke kedai: ${jarak?.toFixed(1)} km`}
                </Text>
              </View>
            )}
          </View>

          {/* 4.2 KAMERA */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📷 Foto Produk / Bukti Pesanan</Text>
            {!permission ? (
              <Text style={styles.info}>Memuat izin kamera...</Text>
            ) : !permission.granted ? (
              <Pressable style={styles.button} onPress={requestPermission}>
                <Text style={styles.buttonText}>Izinkan Kamera</Text>
              </Pressable>
            ) : cameraOn ? (
              <View>
                <CameraView ref={cameraRef} style={styles.camera} facing={facing} />
                <View style={styles.row}>
                  <Pressable style={[styles.button, styles.flex]} onPress={toggleCamera}>
                    <Text style={styles.buttonText}>Ganti ({facing === 'back' ? 'belakang' : 'depan'})</Text>
                  </Pressable>
                  <Pressable style={[styles.button, styles.flex]} onPress={takePhoto}>
                    <Text style={styles.buttonText}>Ambil Foto</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable style={styles.button} onPress={() => setCameraOn(true)}>
                <Text style={styles.buttonText}>Buka Kamera</Text>
              </Pressable>
            )}
            {photoUri && <Image source={{ uri: photoUri }} style={styles.photo} />}
          </View>

          {/* 4.3 DOKUMEN */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📄 Upload Dokumen</Text>
            <Pressable style={styles.button} onPress={pickDocument}>
              <Text style={styles.buttonText}>Pilih File</Text>
            </Pressable>
            {document && (
              <View>
                <Text style={styles.info}>Nama: {document.name}</Text>
                <Text style={styles.info}>Ukuran: {document.size ?? 0} byte</Text>
                <Text style={styles.info}>MIME: {document.mimeType}</Text>
                <Text style={styles.info} numberOfLines={2}>URI: {document.uri}</Text>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SunsetBackground>
  );
}

// 1.3 STYLESHEET SECTION
const brutal = {
  borderWidth: 3,
  borderColor: '#1E1024',
  shadowColor: '#1E1024',
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: 4, height: 4 },
  borderRadius: 10,
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 20, paddingBottom: 60 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontWeight: '700', color: '#1E1024' },
  title: { fontSize: 24, fontWeight: '900', color: '#1E1024', marginVertical: 12 },
  card: { ...brutal, backgroundColor: '#FFF1DC', padding: 14, marginBottom: 16, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '900', color: '#1E1024' },
  button: { ...brutal, backgroundColor: '#FFD23F', paddingVertical: 10, alignItems: 'center' },
  buttonText: { fontWeight: '800', color: '#1E1024' },
  info: { fontSize: 13, color: '#5A4A60' },
  highlight: { fontSize: 14, fontWeight: '800', color: '#1E1024', marginTop: 6 },
  camera: { flex: 1, height: 320, borderRadius: 10, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  flex: { flex: 1 },
  photo: { width: '100%', height: 220, borderRadius: 10, marginTop: 8 },
});
