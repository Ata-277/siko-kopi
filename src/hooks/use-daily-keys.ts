import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { CafeKey } from '@/components/admin-more/keys';
import { useCafe } from '@/context/cafe-context';
import { fetchMyShift } from '@/lib/admin-api';
import { ratingAverage } from '@/lib/back-office';
import { fetchAllReviews } from '@/lib/cafe-api';
import { clockWib } from '@/lib/cafe-time';
import { routes } from '@/lib/routes';

// Empat kunci harian: isi tab Lainnya untuk staff, dan isi Halaman staff untuk owner.
export function useDailyKeys(): { keys: CafeKey[]; load: () => Promise<unknown> } {
  const { branch } = useCafe();
  const branchId = branch?.id;
  const [shift, setShift] = useState('Buka, tutup, dan hitung uang laci');
  const [reviews, setReviews] = useState('Kata pelanggan tentang menu');

  // Dibaca sendiri-sendiri. Yang gagal tetap memakai keterangan biasa.
  const load = useCallback(() => Promise.all([
    branchId && fetchMyShift(branchId).then((s) => setShift(s ? `Berjalan sejak ${clockWib(s.opened_at)}, dibuka ${s.opened_name}` : 'Belum dibuka')).catch(() => {}),
    fetchAllReviews().then((l) => setReviews(l.length ? `Rata-rata ${ratingAverage(l)} dari ${l.length} ulasan terakhir` : 'Belum ada ulasan')).catch(() => {}),
  ]), [branchId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const keys: CafeKey[] = [
    { id: 'shift', title: 'Shift kasir', icon: 'cash', hint: shift, to: routes.adminShift },
    { id: 'ulasan', title: 'Ulasan', icon: 'star', hint: reviews, to: routes.adminSetting('ulasan') },
    { id: 'meja', title: 'QR meja', icon: 'qr-code', hint: 'Stiker scan untuk tiap meja', to: routes.adminSetting('meja') },
    { id: 'menu', title: 'QR menu', icon: 'cafe', hint: 'Kartu scan untuk tiap menu', to: routes.adminSetting('menu') },
  ];
  return { keys, load };
}
