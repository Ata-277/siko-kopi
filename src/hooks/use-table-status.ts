import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { fetchTableStatus, TableStatus } from '@/lib/tables-api';

// shortcut: dibaca ulang tiap 10 detik selama layarnya terbuka; ganti ke Realtime kalau pemakainya sudah banyak.
const POLL_MS = 10_000;

// Status semua meja. null = belum terbaca, atau database-nya belum punya status meja.
export function useTableStatus() {
  const { branch } = useCafe();
  const userId = useAuth().user?.id;
  const branchId = branch?.id;
  const [box, setBox] = useState<{ owner?: string; list: TableStatus[] | null }>({ list: null });
  const reload = useCallback(async () => {
    if (!branchId) return;
    // Gagal dibaca ulang: tetap pakai yang terakhir. Yang berwenang tetap database saat mejanya diambil.
    await fetchTableStatus(branchId).then((list) => setBox({ owner: userId, list })).catch(() => {});
  }, [branchId, userId]);
  useFocusEffect(
    useCallback(() => {
      reload();
      const timer = setInterval(reload, POLL_MS);
      return () => clearInterval(timer);
    }, [reload]),
  );
  return { tables: box.owner === userId ? box.list : null, reload };
}
