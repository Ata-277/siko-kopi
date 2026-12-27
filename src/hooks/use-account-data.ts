import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { accountKey, GUEST, loadAccountData } from '@/lib/account-data';

// Data di HP milik akun yang sedang masuk. Ganti akun: data lama langsung tidak terlihat, sebelum data barunya selesai dibaca.
// empty, valid, dan merge harus tetap (dibuat di luar komponen).
export function useAccountData<T>(key: string, empty: T, valid: (value: unknown) => value is T, merge: (own: T, guest: T) => T): [T, (fn: (data: T) => T) => void] {
  const { user, isLoading } = useAuth();
  const owner = isLoading ? null : (user?.id ?? GUEST);
  const [box, setBox] = useState<{ owner: string; data: T } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let current = true;
    loadAccountData(AsyncStorage, key, owner, empty, valid, merge)
      .catch(() => empty)
      .then((data) => current && setBox({ owner, data }));
    return () => {
      current = false;
    };
  }, [key, owner, empty, valid, merge]);

  useEffect(() => {
    if (box) AsyncStorage.setItem(accountKey(key, box.owner), JSON.stringify(box.data)).catch(() => {});
  }, [key, box]);

  const change = useCallback((fn: (data: T) => T) => setBox((b) => (b && b.owner === owner ? { owner: b.owner, data: fn(b.data) } : b)), [owner]);
  return [box && box.owner === owner ? box.data : empty, change];
}
