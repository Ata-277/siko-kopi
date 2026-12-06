import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Penyimpanan token sesi.
// Android: Keystore, iOS: Keychain (lewat expo-secure-store), jadi token terenkripsi.
// SecureStore tidak tersedia di web, jadi di web dipakai localStorage.

const isWeb = Platform.OS === 'web';

// Saat render statis di web, window belum ada
const hasLocalStorage = (): boolean =>
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

// Bentuk objek ini sesuai kebutuhan opsi `storage` milik Supabase:
// getItem, setItem, dan removeItem.
export const SecureStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (isWeb) {
      return hasLocalStorage() ? window.localStorage.getItem(key) : null;
    }
    return SecureStore.getItemAsync(key);
  },

  setItem: async (key: string, value: string): Promise<void> => {
    if (isWeb) {
      if (hasLocalStorage()) window.localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },

  removeItem: async (key: string): Promise<void> => {
    if (isWeb) {
      if (hasLocalStorage()) window.localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};
