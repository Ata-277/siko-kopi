import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';

import KeyRack, { CafeKey } from '@/components/admin-more/keys';
import Me from '@/components/admin-more/me';
import ThemeToggle from '@/components/theme-toggle';
import { Btn, Screen, Section } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { useDailyKeys } from '@/hooks/use-daily-keys';
import { fetchShifts, fetchStaff } from '@/lib/admin-api';
import { gapText, promoState, shiftGap } from '@/lib/back-office';
import { fetchEvents, fetchPromoCodes } from '@/lib/cafe-api';
import { dayLabel, Hours } from '@/lib/cafe-time';
import { routes } from '@/lib/routes';

type News = Partial<Record<CafeKey['id'], string>>;

const today = (hours: Hours) => {
  const h = hours[new Date(Date.now() + 7 * 3_600_000).getUTCDay()];
  return !h ? 'Hari ini libur' : h.open === h.close ? 'Hari ini buka 24 jam' : `Hari ini ${h.open.replace(':', '.')} sampai ${h.close.replace(':', '.')}`;
};
const lower = (day: string) => day.replace(/^(Hari ini|Besok|Kemarin)$/, (d) => d.toLowerCase());

// Semua yang tidak dibuka tiap menit. Owner dan staff masing-masing punya halamannya sendiri.
export default function AdminMoreScreen() {
  const { user, isOwner } = useAuth();
  if (!user) return null;
  return isOwner ? <OwnerMore /> : <StaffMore />;
}

function StaffMore() {
  const { keys, load } = useDailyKeys();
  return (
    <Screen staged title="Lainnya" back={false} right={<ThemeToggle />} onRefresh={load}>
      <Me />
      <Section title="Dipakai tiap hari"><KeyRack keys={keys} /></Section>
    </Screen>
  );
}

// Tiap kunci menulis keadaannya sekarang, jadi sering kali tidak perlu dibuka.
function OwnerMore() {
  const { info, reload } = useCafe();
  const [news, setNews] = useState<News>({});

  // Dibaca sendiri-sendiri. Yang gagal tetap memakai keterangan biasa.
  const load = useCallback(async () => {
    const tell = (id: CafeKey['id'], job: Promise<string>) => job.then((text) => setNews((n) => ({ ...n, [id]: text }))).catch(() => {});
    const now = Date.now();
    await Promise.all([
      tell('kas', fetchShifts().then((l) => {
        const last = l.find((s) => s.closed_at);
        const gap = last && shiftGap(last);
        return typeof gap === 'number' ? `${gapText(gap)} di shift terakhir` : 'Belum ada shift yang ditutup';
      })),
      tell('promo', fetchPromoCodes().then((l) => {
        const on = l.filter((p) => promoState(p, now) === 'on').length;
        return on ? `${on} kode sedang berlaku` : 'Tidak ada kode yang berlaku';
      })),
      tell('acara', fetchEvents().then(([e]) => (e ? `${e.title}, ${lower(dayLabel(new Date(e.starts_at).getTime(), now))}` : 'Belum ada acara mendatang'))),
      tell('staff', fetchStaff().then((l) => (l.length > 1 ? `${l.length} orang punya akses` : 'Baru kamu sendiri'))),
    ]);
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const keys: CafeKey[] = [
    { id: 'kas', title: 'Rekap kas', icon: 'wallet', hint: news.kas ?? 'Selisih uang laci tiap shift', to: routes.adminCashRecap },
    { id: 'promo', title: 'Kode promo', icon: 'pricetag', hint: news.promo ?? 'Buat dan matikan kode diskon', to: routes.adminSetting('promo') },
    { id: 'acara', title: 'Acara', icon: 'calendar', hint: news.acara ?? 'Poster acara di Info kafe', to: routes.adminSetting('acara') },
    { id: 'jam', title: 'Jam & info', icon: 'time', hint: info ? today(info.hours) : 'Jam buka, alamat, dan fasilitas', to: routes.adminSetting('jam') },
    { id: 'staff', title: 'Akun staff', icon: 'people', hint: news.staff ?? 'Siapa yang boleh masuk ke sini', to: routes.adminStaff },
    { id: 'audit', title: 'Audit log', icon: 'book', hint: 'Siapa mengubah apa, dan kapan', to: routes.adminAudit },
  ];
  return (
    <Screen staged title="Lainnya" back={false} right={<ThemeToggle />} onRefresh={() => Promise.all([load(), reload()])}>
      <Me />
      <Section title="Khusus owner"><KeyRack keys={keys} /></Section>
      <Btn title="Buka halaman staff" icon="people-circle" label="Buka halaman staff: shift kasir, ulasan, QR meja, dan QR menu" style={{ marginTop: 20, marginRight: 4 }} onPress={() => router.push(routes.adminDaily)} />
    </Screen>
  );
}
