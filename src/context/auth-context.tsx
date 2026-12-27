import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type AppRole = 'customer' | 'admin';

export interface Profile {
  id: string;
  full_name: string | null;
  nickname: string | null;
  avatar_url: string | null;
  role: AppRole;
  // Admin dengan akses terbatas. Tidak ada = owner (admin sebelum fitur staff).
  is_staff?: boolean;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  // Role dibaca dari tabel profiles (diatur di database), bukan dari user_metadata.
  profile: Profile | null;
  isAdmin: boolean;
  // Admin penuh: omzet, harga, promo, staff. Database menegakkan batas yang sama.
  isOwner: boolean;
  // true setelah profil (role) selesai dibaca; dipakai supaya admin tidak sempat dilempar ke layar pelanggan.
  profileReady: boolean;
  isLoading: boolean;
  refreshProfile: () => Promise<void>;
  // Tamu: boleh lihat menu dan isi keranjang, tapi harus masuk untuk memesan.
  isGuest: boolean;
  continueAsGuest: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFor, setProfileFor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [guest, setGuest] = useState(false);
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setIsLoading(false));

    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      // Setelah keluar kembali ke halaman pembuka, bukan mode tamu.
      if (newSession) setGuest(false);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const current = useRef(userId);
  useEffect(() => {
    current.current = userId;
  }, [userId]);
  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setProfileFor(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    // Jawaban untuk akun yang sudah keluar datang terlambat: dibuang.
    if (current.current !== userId) return;
    setProfile(error ? null : (data as Profile | null));
    setProfileFor(userId);
  }, [userId]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  // Profil akun sebelumnya tidak dipakai selagi profil yang baru dibaca.
  const mine = profileFor === userId ? profile : null;
  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile: mine,
        isAdmin: mine?.role === 'admin',
        isOwner: mine?.role === 'admin' && !mine.is_staff,
        profileReady: !userId || profileFor === userId,
        isLoading,
        refreshProfile,
        isGuest: guest && !userId,
        continueAsGuest: () => setGuest(true),
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus dipakai di dalam AuthProvider');
  }
  return context;
}
