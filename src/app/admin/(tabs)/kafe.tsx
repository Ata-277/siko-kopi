import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';

import Announce from '@/components/admin-cafe/announce';
import Complaints from '@/components/admin-cafe/complaints';
import CafeDoor from '@/components/admin-cafe/door';
import Reservations from '@/components/admin-cafe/reservations';
import TablesCard from '@/components/admin-cafe/tables-card';
import Skeleton from '@/components/skeleton';
import { Btn, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { cafeError, Complaint, fetchComplaints, fetchReservations, Reservation } from '@/lib/cafe-api';

// Hanya yang diurus tiap hari. Jam, promo, acara, ulasan, dan QR meja ada di tab Lainnya.
export default function AdminCafeScreen() {
  const { isOwner } = useAuth();
  const { branch, info, status, announcements, loaded, reload } = useCafe();
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [complaints, setComplaints] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');

  // Dibaca sendiri-sendiri: yang satu gagal, yang lain tetap tampil.
  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      // Server mengurutkan dari yang paling jauh; di sini yang paling dekat dulu.
      fetchReservations().then((l) => setReservations(l.filter((r) => new Date(r.starts_at).getTime() > Date.now()).reverse())),
      fetchComplaints().then((l) => setComplaints(l.filter((c) => c.status === 'open'))),
    ]);
    const names = ['reservasi', 'laporan'].filter((_, i) => results[i].status === 'rejected');
    const failed = results.find((r) => r.status === 'rejected');
    setError(failed ? `Belum terbaca: ${names.join(' dan ')}. ${cafeError(failed.reason)}` : '');
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  const refresh = () => Promise.all([reload(), load()]);

  return (
    <Screen title="Kafe hari ini" back={false} onRefresh={refresh} staged>
      {info ? (
        <CafeDoor info={info} status={status} onChanged={reload} />
      ) : !loaded ? (
        <View accessible accessibilityLabel="Memuat kafe" accessibilityLiveRegion="polite">
          <Skeleton style={{ height: 214 }} />
          <Skeleton style={{ height: 76, marginTop: 14 }} />
        </View>
      ) : (
        <Notice text={branch ? 'Buka/tutup kafe belum terbaca. Kalau tetap begini, jalankan migrasi kafe_lengkap di Supabase.' : 'Buka/tutup kafe belum terbaca.'} />
      )}
      {!!error && <Notice text={error} />}
      {(!!error || (loaded && !info)) && <Btn title="Coba lagi" icon="refresh" onPress={refresh} />}
      <TablesCard />
      {!!complaints?.length && <Complaints list={complaints} onDone={load} />}
      {reservations ? <Reservations list={reservations} onDone={load} /> : !error && <Skeleton style={{ height: 130, marginTop: 30 }} />}
      {isOwner && loaded && <Announce list={announcements} onChanged={reload} />}
    </Screen>
  );
}
