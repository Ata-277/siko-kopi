import { Redirect } from 'expo-router';
import React from 'react';

import ShiftRecap from '@/components/admin-more/shift-recap';
import { Screen } from '@/components/ui';
import Waiting from '@/components/waiting';
import { useAuth } from '@/context/auth-context';
import { useFetched } from '@/hooks/use-fetched';
import { fetchShifts } from '@/lib/admin-api';
import { routes } from '@/lib/routes';

// Khusus owner: selisih uang laci dari shift-shift yang sudah ditutup.
export default function AdminCashRecapScreen() {
  const { isOwner } = useAuth();
  const { data: list, error, load } = useFetched(fetchShifts, isOwner);
  if (!isOwner) return <Redirect href={routes.admin} />;
  return (
    <Screen staged title="Rekap kas" onRefresh={load}>
      {list && !error ? <ShiftRecap list={list} /> : <Waiting ready={false} error={error} onRetry={load} what="Rekap" heights={[150, 110]} />}
    </Screen>
  );
}
