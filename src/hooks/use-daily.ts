import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { Daily, fetchDaily } from '@/lib/rewards';

// Check-in dan ulang tahun. null = belum masuk atau fiturnya belum aktif di database.
export function useDaily() {
  const { user } = useAuth();
  const userId = user?.id;
  const [daily, setDaily] = useState<Daily | null>(null);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    setDaily(userId ? await fetchDaily() : null);
    setLoaded(true);
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { daily, loaded, reload };
}
