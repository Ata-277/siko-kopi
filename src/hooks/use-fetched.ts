import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { cafeError } from '@/lib/cafe-api';

// Data yang dibaca tiap kali layarnya dibuka. data undefined = belum terbaca.
// fetch harus tetap (fungsi di luar komponen, atau useCallback). on = false: belum boleh dibaca.
export function useFetched<T>(fetch: () => Promise<T>, on = true) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setData(await fetch());
      setError('');
    } catch (e) {
      setError(cafeError(e));
    }
  }, [fetch]);
  useFocusEffect(
    useCallback(() => {
      if (on) load();
    }, [load, on])
  );
  return { data, setData, error, load };
}
