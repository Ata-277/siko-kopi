import React, { useState } from 'react';

import ShiftDesk from '@/components/admin-more/shift';
import { Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';

// Semua admin membuka dan menutup shift di sini. Selisih kasnya ada di Rekap kas, khusus owner.
export default function AdminShiftScreen() {
  const { isOwner } = useAuth();
  // Ditarik ke bawah: meja shiftnya ikut membaca ulang.
  const [turn, setTurn] = useState(0);
  return (
    <Screen staged title="Shift kasir" onRefresh={async () => setTurn((n) => n + 1)}>
      <ShiftDesk turn={turn} isOwner={isOwner} />
    </Screen>
  );
}
