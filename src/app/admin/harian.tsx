import React from 'react';

import KeyRack from '@/components/admin-more/keys';
import { Screen, Section } from '@/components/ui';
import { useDailyKeys } from '@/hooks/use-daily-keys';

// Dibuka owner dari tab Lainnya, untuk mengerjakan yang biasanya dikerjakan staff.
export default function AdminDailyScreen() {
  const { keys, load } = useDailyKeys();
  return (
    <Screen staged title="Halaman staff" onRefresh={load}>
      <Section title="Dipakai tiap hari"><KeyRack keys={keys} /></Section>
    </Screen>
  );
}
