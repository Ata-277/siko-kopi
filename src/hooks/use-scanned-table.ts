import { useFocusEffect } from 'expo-router';
import { Dispatch, SetStateAction, useCallback, useRef } from 'react';

import type { MethodState } from '@/components/checkout-method';
import { ScannedTable, scannedTable } from '@/lib/table-session';

// Habis scan QR meja: cara ambilnya jadi makan di tempat dan nomornya terisi.
// Tiap scan dipasang sekali saja, jadi pilihan pelanggan sesudahnya tidak ditimpa.
export function useScannedTable(setMethod: Dispatch<SetStateAction<MethodState>>) {
  const applied = useRef<ScannedTable | null>(null);
  useFocusEffect(
    useCallback(() => {
      const scan = scannedTable();
      if (!scan || scan === applied.current) return;
      applied.current = scan;
      setMethod((m) => ({ ...m, fulfillment: 'dine_in', tableNo: scan.table, pickupAt: null }));
    }, [setMethod]),
  );
}
