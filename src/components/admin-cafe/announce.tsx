import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AuthTabs } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import { AnnouncementStrip } from '@/components/home-status';
import { Btn, Field, Muted, Notice, Section, Toggle } from '@/components/ui';
import { fadeIn, fadeOut, layoutShift } from '@/constants/motion';
import { usePalette } from '@/context/theme';
import { addAnnouncement, Announcement, broadcast, cafeError, deleteAnnouncement } from '@/lib/cafe-api';
import { dateTimeWib } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';

const HOUR = 3_600_000;
const DURATIONS = [{ title: '2 jam', ms: 2 * HOUR }, { title: '12 jam', ms: 12 * HOUR }, { title: '3 hari', ms: 72 * HOUR }];

// Khusus owner. Yang tayang dan yang sedang ditulis digambar persis seperti di Beranda pelanggan.
export default function Announce({ list, onChanged }: { list: Announcement[]; onChanged: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [duration, setDuration] = useState(0);
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });

  const publish = async () => {
    if (push && !(await confirmAction('Kirim ke semua pelanggan?', 'Notifikasinya masuk ke semua pelanggan yang menyalakan notifikasi promo, dan tidak bisa ditarik lagi.', 'Kirim'))) return;
    setBusy(true);
    setMsg({ text: '', ok: true });
    try {
      await addAnnouncement(text, new Date(Date.now() + DURATIONS[duration].ms).toISOString());
      // Sudah tayang mulai dari sini: kegagalan notifikasi tidak boleh membuatnya ditayangkan dua kali.
      const sent = push ? await broadcast('Kabar dari Siko Kopi', text).catch(() => null) : 0;
      setMsg(
        sent === null ? { text: 'Pengumuman tayang, tapi notifikasinya gagal dikirim.', ok: false } : { text: push ? `Pengumuman tayang dan dikirim ke ${sent} pelanggan.` : 'Pengumuman tayang di Beranda pelanggan.', ok: true }
      );
      setText('');
      setPush(false);
      await onChanged();
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    setBusy(false);
  };

  return (
    <Section title="Pengumuman">
      {list.map((a) => <Animated.View key={a.id} layout={layoutShift} entering={fadeIn} exiting={fadeOut}><Live announcement={a} onChanged={onChanged} /></Animated.View>)}
      <Brutal innerStyle={styles.card}>
        <Field label="Tulis pengumuman" value={text} onChangeText={setText} maxLength={140} multiline placeholder="Contoh: Croissant baru keluar oven!" hint={`${text.length}/140`} />
        {text.trim() !== '' && (
          <View style={styles.preview}>
            <Muted>Begini tampilnya di Beranda pelanggan:</Muted>
            <AnnouncementStrip text={text.trim()} style={{ marginTop: 6 }} />
          </View>
        )}
        <Muted style={styles.label}>Tayang selama</Muted>
        <AuthTabs small labels={DURATIONS.map((d) => d.title)} index={duration} onChange={setDuration} />
        <View style={styles.push}>
          <Toggle icon="notifications-outline" title="Kirim juga sebagai notifikasi" hint="Ke semua pelanggan yang menyalakan notifikasi promo." value={push} onChange={setPush} />
        </View>
        <Notice text={msg.text} ok={msg.ok} />
        <Btn title={push ? 'Tayangkan dan kirim' : 'Tayangkan'} icon="megaphone" busy={busy} disabled={text.trim().length < 3} onPress={publish} />
      </Brutal>
    </Section>
  );
}

function Live({ announcement: a, onChanged }: { announcement: Announcement; onChanged: () => Promise<void> }) {
  const Senja = usePalette();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await deleteAnnouncement(a.id);
      await onChanged();
    } catch (e) {
      setError(cafeError(e));
    }
    setBusy(false);
  };
  return (
    <View style={styles.live}>
      <AnnouncementStrip text={a.body} />
      <View style={styles.row}>
        <Muted style={{ flex: 1 }}>{`Tayang sampai ${dateTimeWib(a.expires_at).replace(/^(Hari ini|Besok)/, (d) => d.toLowerCase())}`}</Muted>
        <Btn title="Turunkan" small bg={Senja.field} busy={busy} label={`Turunkan pengumuman: ${a.body}`} onPress={remove} />
      </View>
      <Notice text={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, paddingTop: 0 },
  preview: { marginTop: 12 },
  label: { marginTop: 16, marginBottom: 6 },
  push: { marginTop: 14 },
  live: { marginBottom: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
});
