import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import EventPoster from '@/components/event-poster';
import PopIn from '@/components/pop-in';
import Skeleton from '@/components/skeleton';
import Storefront from '@/components/storefront';
import SubPage from '@/components/sub-page';
import { Text } from '@/components/text';
import { Btn, Notice, SheetTitle } from '@/components/ui';
import { Accent, Fixed, Palette } from '@/constants/senja';
import { useCafe } from '@/context/cafe-context';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { usePartSeen } from '@/hooks/use-seen';
import { CafeEvent, fetchEvents } from '@/lib/cafe-api';
import { describeStatus } from '@/lib/cafe-status';
import { scheduleEventReminder } from '@/lib/notifications';
import { routes } from '@/lib/routes';

// Warna centang fasilitas di mode gelap.
const TICK: Accent[] = ['lilac', 'yellow', 'pink', 'peach'];

export default function CafeScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { branch, info, status, loaded, reload } = useCafe();
  const [events, setEvents] = useState<CafeEvent[]>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const [eventsFailed, setEventsFailed] = useState(false);
  // Pesan pengingat muncul di acara yang ditekan.
  const [msg, setMsg] = useState<{ id: number; text: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setEvents(await fetchEvents());
      setEventsFailed(false);
    } catch {
      setEventsFailed(true);
    } finally {
      setEventsLoaded(true);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const remind = async (e: CafeEvent) => {
    const ok = await scheduleEventReminder(e);
    setMsg({ id: e.id, ok, text: ok ? `Kamu akan diingatkan 1 jam sebelum ${e.title}.` : 'Pengingat belum bisa dipasang. Izinkan notifikasi dulu, atau acaranya sudah terlalu dekat.' });
  };

  const view = status && describeStatus(status, Date.now());
  const address = info?.address ?? branch?.address;
  const maps = info?.maps_url ?? (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${branch?.name ?? 'Siko Kopi'} ${address}`)}` : null);

  return (
    <SubPage staged title="Info kafe" wall={<Storefront view={view} hours={info?.hours ?? null} loading={!loaded && !info} />} wallStyle={{ paddingTop: 0, paddingBottom: 0 }} onRefresh={() => Promise.all([load(), reload()])}>
      {view && <Text style={styles.detail}>{view.detail}</Text>}
      {info?.about && <Text raw style={styles.about}>{info.about}</Text>}
      <Btn title="Keliling kafe" icon="cube" bg={Senja.yellow} style={styles.wide} onPress={() => router.push(routes.cafeMap)} />
      <Btn title="Reservasi meja" icon="calendar" style={styles.wide} onPress={() => router.push(routes.reservation)} />

      <SheetTitle>Lokasi dan kontak</SheetTitle>
      <Text raw style={styles.strong}>{branch?.name ?? 'Siko Kopi'}</Text>
      {address ? <Text raw style={styles.text}>{address}</Text> : !loaded ? <Skeleton style={{ width: '70%', height: 18, marginTop: 5 }} /> : <Text style={styles.text}>{branch ? 'Alamat belum diisi.' : 'Alamatnya belum bisa dimuat. Tarik ke bawah untuk mencoba lagi.'}</Text>}
      <View style={styles.actions}>
        {maps && <Btn title="Buka peta" icon="navigate" bg={Senja.yellow} style={{ flexGrow: 1 }} onPress={() => Linking.openURL(maps)} />}
        {info?.whatsapp && <Btn title="WhatsApp" icon="logo-whatsapp" bg={Senja.lilac} style={{ flexGrow: 1 }} onPress={() => Linking.openURL(`https://wa.me/${info.whatsapp}`)} />}
      </View>

      {!!info?.facilities.length && (
        <>
          <SheetTitle>Yang ada di sini</SheetTitle>
          <Facilities list={info.facilities} />
        </>
      )}

      <SheetTitle>Acara</SheetTitle>
      {!eventsLoaded && <Skeleton style={{ height: 150, marginTop: 4 }} />}
      {eventsLoaded && events.length === 0 && <Text style={styles.text}>{eventsFailed ? 'Acaranya belum bisa dimuat. Tarik ke bawah untuk mencoba lagi.' : 'Belum ada acara. Begitu ada, posternya ditempel di sini.'}</Text>}
      {events.map((e, i) => (
        <View key={e.id}>
          <EventPoster title={e.title} description={e.description} at={new Date(e.starts_at).getTime()} index={i}>
            {Platform.OS !== 'web' && <Btn title="Ingatkan aku" icon="alarm-outline" bg={Fixed.field} small style={{ alignSelf: 'flex-start', marginTop: 12 }} onPress={() => remind(e)} />}
          </EventPoster>
          {msg?.id === e.id && <Notice text={msg.text} ok={msg.ok} />}
        </View>
      ))}
    </SubPage>
  );
}

// Centangnya muncul satu per satu begitu daftarnya terlihat.
function Facilities({ list }: { list: string[] }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  const dark = useThemeMode() === 'dark';
  return (
    <View style={styles.facilities}>
      {list.map((f, i) => (
        <View key={f} style={styles.facility}>
          <PopIn on={seen} order={Math.min(i, 6) / 2}><Ionicons name="checkmark-circle" size={20} color={dark ? Fixed[TICK[i % TICK.length]] : Senja.ink} /></PopIn>
          <Text style={styles.facilityText}>{f}</Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  detail: { marginTop: 18, fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.title },
  about: { marginTop: 8, fontSize: 15, lineHeight: 22, fontWeight: '600', color: Senja.ink },
  wide: { marginTop: 14, marginRight: 4 },
  strong: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  text: { marginTop: 2, fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  facilities: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  facility: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '50%', paddingRight: 8 },
  facilityText: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '700', color: Senja.ink },
});
