import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import { DayPhase, dayPhase } from '@/lib/day-phase';

// Waktu sekarang (pagi/siang/sore/malam): dicek saat layar dibuka dan tiap menit selama terbuka.
// null hanya di web, sebelum jam perangkat terbaca.
export function useDayPhase(): DayPhase | null {
  const [phase, setPhase] = useState<DayPhase | null>(() => (Platform.OS === 'web' ? null : dayPhase(new Date().getHours())));
  useFocusEffect(
    useCallback(() => {
      const update = () => setPhase(dayPhase(new Date().getHours()));
      update();
      const timer = setInterval(update, 60_000);
      return () => clearInterval(timer);
    }, []),
  );
  return phase;
}
