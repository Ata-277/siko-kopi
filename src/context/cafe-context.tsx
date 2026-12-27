import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { Announcement, CafeInfo, CafeStatus, fetchAnnouncements, fetchCafeInfo, fetchCafeStatus } from '@/lib/cafe-api';
import { Branch, fetchBranches } from '@/lib/orders-api';

interface CafeContextType {
  branch: Branch | null;
  info: CafeInfo | null;
  status: CafeStatus | null;
  announcements: Announcement[];
  // Sudah pernah dicoba dimuat, berhasil atau tidak.
  loaded: boolean;
  reload: () => Promise<void>;
}

const CafeContext = createContext<CafeContextType | undefined>(undefined);

// Satu kafe: cabang aktif pertama. Status diperbarui tiap menit selama aplikasi terbuka.
export function CafeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [branch, setBranch] = useState<Branch | null>(null);
  const [info, setInfo] = useState<CafeInfo | null>(null);
  const [status, setStatus] = useState<CafeStatus | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [first] = await fetchBranches();
      setBranch(first ?? null);
      if (!first) return;
      const [i, s, a] = await Promise.all([fetchCafeInfo(first.id), fetchCafeStatus(first.id), fetchAnnouncements()]);
      setInfo(i);
      setStatus(s);
      setAnnouncements(a);
    } catch {
      // offline atau migrasi belum dijalankan: bagian status tidak ditampilkan
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(() => AppState.currentState === 'active' && reload(), 60_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && reload());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [reload, userId]);

  const value = useMemo(() => ({ branch, info, status, announcements, loaded, reload }), [branch, info, status, announcements, loaded, reload]);
  return <CafeContext.Provider value={value}>{children}</CafeContext.Provider>;
}

export function useCafe(): CafeContextType {
  const context = useContext(CafeContext);
  if (!context) throw new Error('useCafe harus dipakai di dalam CafeProvider');
  return context;
}
