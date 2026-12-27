import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { fetchVouchers, Voucher } from '@/lib/rewards';

const NONE: Voucher[] = [];

export function useVouchers() {
  const { user } = useAuth();
  const userId = user?.id;
  // Pemiliknya ikut dicatat: kalau ganti akun, voucher akun lama tidak boleh ikut tampil.
  const [state, setState] = useState<{ owner?: string; list: Voucher[]; failed: boolean }>({ list: NONE, failed: false });
  const reload = useCallback(async () => {
    if (!userId) return;
    const list = await fetchVouchers();
    // Gagal memuat ulang: tetap pakai daftar terakhir.
    setState((s) => ({ owner: userId, list: list ?? (s.owner === userId ? s.list : NONE), failed: !list }));
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const mine = !!userId && state.owner === userId;
  return { vouchers: mine ? state.list : NONE, loaded: mine, failed: mine && state.failed, reload };
}
