import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import type { ThemeMode } from '@/constants/senja';
import { LanguageProvider } from '@/context/language';
import { ThemeModeProvider } from '@/context/theme';
import { useAccountData } from '@/hooks/use-account-data';
import type { Lang } from '@/lib/i18n';
import type { Racikan } from '@/lib/racikan';

export interface SavedRacikan extends Racikan {
  key: string;
  productId: number;
}

// Milik akun, tapi disimpan hanya di HP ini (bukan di server), termasuk catatan alergi.
interface Personal {
  sugar: string | null;
  milk: string | null;
  allergy: string;
  addresses: string[];
  saved: SavedRacikan[];
}
// Milik HP-nya: sama untuk siapa pun yang masuk.
interface Device {
  language: Lang;
  theme: ThemeMode;
}
export type Preferences = Personal & Device;

const EMPTY: Personal = { sugar: null, milk: null, allergy: '', addresses: [], saved: [] };
const PERSONAL_KEY = 'siko_pribadi_v1';
const DEVICE_KEY = 'siko_prefs_v1';

const isPersonal = (value: unknown): value is Personal => {
  const v = value as Personal | null;
  return !!v && typeof v === 'object' && typeof v.allergy === 'string' && Array.isArray(v.addresses) && Array.isArray(v.saved);
};
const mergePersonal = (own: Personal, guest: Personal): Personal => ({
  sugar: own.sugar ?? guest.sugar,
  milk: own.milk ?? guest.milk,
  allergy: own.allergy || guest.allergy,
  addresses: [...new Set([...own.addresses, ...guest.addresses])].slice(0, 3),
  saved: [...own.saved, ...guest.saved.filter((g) => !own.saved.some((s) => s.key === g.key))].slice(0, 20),
});

interface PreferencesContextType extends Preferences {
  update: (patch: Partial<Preferences>) => void;
  rememberAddress: (address: string) => void;
  toggleSaved: (item: SavedRacikan) => void;
  clearAll: () => void;
}

const PreferencesContext = createContext<PreferencesContextType | undefined>(undefined);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  const [personal, change] = useAccountData(PERSONAL_KEY, EMPTY, isPersonal, mergePersonal);
  const [device, setDevice] = useState<Device>({ language: 'id', theme: 'light' });

  const keepDevice = useCallback((next: Device) => {
    setDevice(next);
    AsyncStorage.setItem(DEVICE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(DEVICE_KEY)
      .then((raw) => {
        if (!raw) return;
        // Versi lama juga menaruh alamat dan alergi di sini, dipakai bersama semua akun: ditimpa tanpa keduanya.
        const { language = 'id', theme = 'light' } = JSON.parse(raw) as Partial<Device>;
        keepDevice({ language, theme });
      })
      .catch(() => {});
  }, [keepDevice]);

  const value: PreferencesContextType = {
    ...personal,
    ...device,
    update: ({ language, theme, ...rest }) => {
      if (language || theme) keepDevice({ language: language ?? device.language, theme: theme ?? device.theme });
      if (Object.keys(rest).length > 0) change((p) => ({ ...p, ...rest }));
    },
    rememberAddress: (address) => change((p) => ({ ...p, addresses: [address, ...p.addresses.filter((a) => a !== address)].slice(0, 3) })),
    toggleSaved: (item) =>
      change((p) => ({ ...p, saved: p.saved.some((s) => s.key === item.key) ? p.saved.filter((s) => s.key !== item.key) : [item, ...p.saved].slice(0, 20) })),
    clearAll: () => change(() => EMPTY),
  };
  return (
    <PreferencesContext.Provider value={value}>
      {/* Layar admin hanya bahasa Indonesia. */}
      <LanguageProvider lang={isAdmin ? 'id' : device.language}>
        <ThemeModeProvider mode={device.theme}>{children}</ThemeModeProvider>
      </LanguageProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextType {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences harus dipakai di dalam PreferencesProvider');
  return context;
}
