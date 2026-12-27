import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';

import Bubble from '@/components/bubble';
import Fold from '@/components/fold';
import NameCup from '@/components/name-cup';
import { Paper } from '@/components/order-ticket';
import PhotoField, { Photo } from '@/components/photo-field';
import PickGrid from '@/components/pick-grid';
import SubPage from '@/components/sub-page';
import SuggestionBox from '@/components/suggestion-box';
import { Text } from '@/components/text';
import { Btn, Field, Notice, SheetTitle } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { ThemeScope, useStyles, useThemeMode } from '@/context/theme';
import { useDayPhase } from '@/hooks/use-day-phase';
import { cafeError, Complaint, COMPLAINT_LABEL, ComplaintCategory, fetchComplaints, submitComplaint } from '@/lib/cafe-api';
import { dateTimeWib } from '@/lib/cafe-time';

const FAQ = [
  ['Gimana cara bayarnya?', 'Bayar di kasir saat mengambil pesanan, atau ke kurir kalau diantar. Belum ada pembayaran di dalam aplikasi.'],
  ['Bisa batalkan pesanan?', 'Bisa, selama belum dikonfirmasi barista. Buka pesanannya, lalu tekan Batalkan pesanan. Voucher yang dipakai otomatis kembali.'],
  ['Kapan stempel masuk?', 'Begitu barista menandai pesananmu selesai. Makanan dan biji kopi tidak dihitung.'],
  ['Kafe tutup, masih bisa pesan?', 'Bisa. Di Keranjang pilih Bawa pulang, lalu Jadwalkan jam ambilnya.'],
  ['Pesananku salah atau tumpah', 'Tulis di kertas di bawah, lalu kirim. Kafe membalas lewat notifikasi.'],
];

// Balon jawaban: mode terang selalu ungu, mode gelap tiap pertanyaan punya warnanya sendiri.
const ANSWER = [Fixed.lilac, Fixed.yellow, Fixed.pink, Fixed.peach, Fixed.orange];

export default function HelpScreen() {
  const dark = useThemeMode() === 'dark';
  const styles = useStyles(makeStyles);
  const phase = useDayPhase();
  const narrow = useWindowDimensions().width < 350;
  const { order } = useLocalSearchParams<{ order?: string }>();
  const { user } = useAuth();
  const { branch, info } = useCafe();
  const [open, setOpen] = useState<number | null>(null);
  const [category, setCategory] = useState<ComplaintCategory>('salah');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState(order ?? '');
  const [photo, setPhoto] = useState<string | null>(null);
  const [list, setList] = useState<Complaint[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setList(await fetchComplaints());
      setListFailed(false);
    } catch {
      setListFailed(true);
    }
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const send = async () => {
    if (!branch) return setMsg({ text: 'Kafe belum tersambung, coba lagi sebentar.', ok: false });
    setBusy(true);
    setMsg(null);
    try {
      await submitComplaint(branch.id, category, message, code, photo);
      setMessage('');
      setPhoto(null);
      setSent((n) => n + 1);
      setMsg({ text: 'Laporan terkirim. Kamu dapat notifikasi begitu dibalas.', ok: true });
      await load();
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubPage
      staged
      title="Bantuan"
      onRefresh={load}
      wall={
        <View style={styles.counter}>
          <NameCup rise scale={narrow ? 0.62 : 0.8} name="Siko Kopi" phase={phase} />
          <View style={{ flex: 1 }}>
            <Bubble pop={2} side="left" bg={Fixed.field} style={{ alignSelf: 'stretch' }}>
              <Text style={styles.hello}>Ada yang bisa dibantu?</Text>
              <Text style={styles.helloText}>{info?.whatsapp ? 'Chat saja, kasir yang membalas.' : 'Cari jawabannya di bawah, atau tulis laporan.'}</Text>
              {info?.whatsapp && <Btn title="Chat kasir" label="Chat kasir di WhatsApp" icon="logo-whatsapp" small style={{ marginTop: 10, marginBottom: 4, alignSelf: 'flex-start' }} onPress={() => Linking.openURL(`https://wa.me/${info.whatsapp}`)} />}
            </Bubble>
          </View>
        </View>
      }>
      <SheetTitle>Sering ditanyakan</SheetTitle>
      {FAQ.map(([q, a], i) => (
        <Fold key={q} title={q} open={open === i} onToggle={() => setOpen(open === i ? null : i)}>
          <Bubble pop={0} side="left" bg={ANSWER[dark ? i : 0]} style={{ marginRight: 24 }}><Text style={[styles.answer, styles.inBubble]}>{a}</Text></Bubble>
        </Fold>
      ))}

      <SheetTitle>Laporkan masalah</SheetTitle>
      {!user ? (
        <>
          <Text style={styles.answer}>Masuk dulu supaya kafe bisa membalas laporanmu.</Text>
          <Btn title="Masuk atau daftar" style={{ marginTop: 14, marginRight: 4 }} onPress={() => router.push('/login')} />
        </>
      ) : (
        <>
          <ThemeScope mode="light">
            <Paper still>
              <Text style={styles.label}>Masalahnya apa?</Text>
              <PickGrid columns={2} value={category} onPick={setCategory} options={(Object.keys(COMPLAINT_LABEL) as ComplaintCategory[]).map((c) => ({ key: c, label: COMPLAINT_LABEL[c] }))} />
              <Field label="Ceritakan masalahnya" value={message} onChangeText={setMessage} multiline maxLength={500} placeholder="Contoh: pesan oat milk, yang datang susu biasa." />
              <Field label="Kode pesanan (opsional)" value={code} onChangeText={(v) => setCode(v.toUpperCase())} placeholder="SK-000123" autoCapitalize="characters" maxLength={15} />
              <PhotoField bucket="laporan" path={photo} onChange={setPhoto} hint="Opsional. Hanya kamu dan kafe yang bisa melihatnya." />
              <Btn title="Kirim laporan" style={{ marginTop: 16, marginRight: 4, marginBottom: 8 }} busy={busy} disabled={message.trim().length < 5} onPress={send} />
            </Paper>
          </ThemeScope>
          {msg && <Notice text={msg.text} ok={msg.ok} />}
          <SuggestionBox sent={sent} />
        </>
      )}

      <Notice text={listFailed ? 'Laporanmu belum bisa dimuat. Tarik ke bawah untuk mencoba lagi.' : ''} />
      {list.length > 0 && (
        <>
          <SheetTitle>Laporanmu</SheetTitle>
          {list.map((c, i) => (
            <View key={c.id} style={styles.thread}>
              <Text style={styles.when}>{COMPLAINT_LABEL[c.category]}{c.order ? ` · ${c.order.code}` : ''} · {dateTimeWib(c.created_at)}</Text>
              <Bubble pop={Math.min(i, 3) * 2} side="right" bg={Fixed.yellow} style={{ marginLeft: 36 }}>
                <Text raw style={[styles.answer, styles.inBubble]}>{c.message}</Text>
                {c.photo && <Photo bucket="laporan" path={c.photo} style={{ width: 220, marginTop: 8 }} />}
              </Bubble>
              {c.reply ? (
                <Bubble pop={Math.min(i, 3) * 2 + 1} side="left" bg={Fixed.lilac} style={{ marginRight: 36 }}><Text raw style={[styles.answer, styles.inBubble]}>{c.reply}</Text></Bubble>
              ) : (
                <Text style={styles.waiting}>Kafe belum membalas</Text>
              )}
            </View>
          ))}
        </>
      )}
    </SubPage>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  counter: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  hello: { fontSize: 20, lineHeight: 25, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  helloText: { marginTop: 2, fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.ink },
  answer: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: Senja.ink },
  inBubble: { color: Fixed.ink },
  label: { marginBottom: 6, fontSize: 14, lineHeight: 20, fontWeight: '900', color: Fixed.ink },
  thread: { gap: 8, marginBottom: 22 },
  when: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.inkSoft },
  waiting: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: Senja.inkSoft },
});
