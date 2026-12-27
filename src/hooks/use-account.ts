import { useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { confirmAction } from '@/lib/confirm';
import { unregisterPushToken } from '@/lib/notifications';
import { PHOTO_ERROR, pickAndUploadAvatar } from '@/lib/profile-api';
import { supabase } from '@/lib/supabase';

// Ganti foto dan keluar, dipakai profil pelanggan dan profil admin.
export function useAccount() {
  const { user, profile, refreshProfile } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const changePhoto = async () => {
    if (!user) return;
    setUploading(true);
    setMsg(null);
    const result = await pickAndUploadAvatar(user.id);
    if (result.ok) {
      await refreshProfile();
      setMsg({ text: 'Foto profil diperbarui.', ok: true });
    } else if (result.reason !== 'cancelled') {
      setMsg({ text: PHOTO_ERROR[result.reason], ok: false });
    }
    setUploading(false);
  };

  const signOut = async () => {
    if (!(await confirmAction('Keluar dari akun?', 'Kamu perlu masuk lagi untuk melanjutkan.', 'Keluar'))) return;
    setSigningOut(true);
    await unregisterPushToken().catch(() => {});
    const { error } = await supabase.auth.signOut();
    if (error) {
      setMsg({ text: 'Gagal keluar. Coba lagi.', ok: false });
      setSigningOut(false);
    }
  };

  const name = profile?.nickname || profile?.full_name || user?.email?.split('@')[0] || 'Kamu';
  return { name, uploading, signingOut, msg, changePhoto, signOut };
}
