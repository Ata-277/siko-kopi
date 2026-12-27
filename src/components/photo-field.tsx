import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, View } from 'react-native';
import type { ImageStyle } from 'expo-image';

import { Btn, Muted, Notice } from '@/components/ui';
import { Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { useAuth } from '@/context/auth-context';
import { deletePhoto, PhotoBucket, photoUrl, PHOTO_ERROR, pickAndUploadImage } from '@/lib/profile-api';

// Foto dari Storage. Bucket laporan privat, jadi alamatnya diminta dulu dan hanya berlaku sebentar.
export function Photo({ bucket, path, style }: { bucket: PhotoBucket; path: string; style?: StyleProp<ImageStyle> }) {
  const styles = useStyles(makeStyles);
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    photoUrl(bucket, path).then((u) => alive && setUri(u));
    return () => {
      alive = false;
    };
  }, [bucket, path]);
  return <Image source={uri ? { uri } : undefined} style={[styles.photo, style]} contentFit="cover" transition={150} accessibilityLabel="Foto dari pelanggan" />;
}

// saved = foto yang sudah tersimpan di database. Filenya baru dihapus oleh pemanggil setelah perubahan disimpan.
export default function PhotoField({ bucket, path, saved, onChange, hint }: { bucket: PhotoBucket; path: string | null; saved?: string | null; onChange: (path: string | null) => void; hint: string }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;

  const pick = async () => {
    setBusy(true);
    setError('');
    const result = await pickAndUploadImage(bucket, user.id, 'foto', 8);
    if (result.ok) onChange(result.path);
    else if (result.reason !== 'cancelled') setError(result.reason === 'too_big' ? 'Ukuran foto maksimal 8 MB.' : PHOTO_ERROR[result.reason]);
    setBusy(false);
  };

  return (
    <View style={{ marginTop: 14 }}>
      {path && <Photo bucket={bucket} path={path} style={{ marginBottom: 10 }} />}
      {path ? (
        <Btn title="Hapus foto" icon="trash-outline" small bg={Senja.cream} style={styles.left} onPress={() => { if (path !== saved) deletePhoto(bucket, path); onChange(null); }} />
      ) : (
        <>
          <Btn title="Tambah foto" icon="image-outline" small bg={Senja.cream} style={styles.left} busy={busy} onPress={pick} />
          <Muted style={{ marginTop: 6 }}>{hint}</Muted>
        </>
      )}
      <Notice text={error} />
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  photo: { width: '100%', height: 180, borderRadius: 10, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.peach },
  left: { alignSelf: 'flex-start' },
});
