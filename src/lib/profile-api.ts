import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export type UploadResult = { ok: true; url: string; path: string } | { ok: false; reason: 'cancelled' | 'too_big' | 'bad_type' | 'failed' };
export type AvatarResult = UploadResult;

export const PHOTO_ERROR: Record<string, string> = {
  too_big: 'Ukuran foto maksimal 2 MB.',
  bad_type: 'Pilih foto JPG, PNG, atau WEBP.',
  failed: 'Foto gagal diunggah. Coba lagi.',
};

// Pilih foto (jpeg/png/webp) lalu unggah ke bucket Storage di `<folder>/<nama>-<waktu>.<ext>`.
export async function pickAndUploadImage(bucket: string, folder: string, name: string, maxMb = 2): Promise<UploadResult> {
  const maxBytes = maxMb * 1024 * 1024;
  const picked = await DocumentPicker.getDocumentAsync({ type: ALLOWED, copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets?.[0]) return { ok: false, reason: 'cancelled' };
  const asset = picked.assets[0];
  const mime = asset.mimeType ?? '';
  if (!ALLOWED.includes(mime)) return { ok: false, reason: 'bad_type' };
  if (asset.size && asset.size > maxBytes) return { ok: false, reason: 'too_big' };

  try {
    const body =
      Platform.OS === 'web' && asset.file ? asset.file : await (await fetch(asset.uri)).arrayBuffer();
    const size = body instanceof ArrayBuffer ? body.byteLength : (body as Blob).size;
    if (size > maxBytes) return { ok: false, reason: 'too_big' };

    const path = `${folder}/${name}-${Date.now()}.${EXT[mime]}`;
    const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: mime, upsert: false });
    if (error) throw error;
    return { ok: true, path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

// ulasan = publik, laporan = hanya pengirim dan admin (alamat berlaku 1 jam).
export type PhotoBucket = 'ulasan' | 'laporan';
export async function photoUrl(bucket: PhotoBucket, path: string): Promise<string | null> {
  const files = supabase.storage.from(bucket);
  if (bucket === 'ulasan') return files.getPublicUrl(path).data.publicUrl;
  return (await files.createSignedUrl(path, 3600)).data?.signedUrl ?? null;
}
export const deletePhoto = async (bucket: PhotoBucket, path: string) => {
  await supabase.storage.from(bucket).remove([path]).catch(() => {});
};

// Foto profil: avatars/<id akun>/avatar-<waktu>.<ext>, lalu simpan URL-nya di profil.
export async function pickAndUploadAvatar(userId: string): Promise<AvatarResult> {
  const res = await pickAndUploadImage('avatars', userId, 'avatar');
  if (!res.ok) return res;
  const { error } = await supabase.from('profiles').update({ avatar_url: res.url }).eq('id', userId);
  return error ? { ok: false, reason: 'failed' } : res;
}
