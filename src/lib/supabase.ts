import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { SecureStorageAdapter } from '@/lib/secure-storage';

// URL dan key diambil dari file .env, tidak ditulis langsung di kode.
// Nilai EXPO_PUBLIC_* dibaca Expo saat bundling.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY di file .env, lalu jalankan ulang expo start.'
  );
}

// Satu klien untuk seluruh aplikasi (singleton)
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: SecureStorageAdapter, // sesi disimpan lewat SecureStore
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // aplikasi mobile tidak membaca sesi dari URL
  },
});

// Perbarui token otomatis hanya saat aplikasi sedang dibuka
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
