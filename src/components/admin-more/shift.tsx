import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import PunchClock, { PunchOut } from '@/components/admin-more/punch-clock';
import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import MoneyField from '@/components/money-field';
import { Text } from '@/components/text';
import { Btn, Field, Notice } from '@/components/ui';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useCafe } from '@/context/cafe-context';
import { usePalette, useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { useFetched } from '@/hooks/use-fetched';
import Waiting from '@/components/waiting';
import { closeShift, fetchMyShift, OpenShift, openShift } from '@/lib/admin-api';
import { elapsed } from '@/lib/back-office';
import { cafeError } from '@/lib/cafe-api';
import { confirmAction } from '@/lib/confirm';

const EMPTY = { opening: '', cash: '', nonCash: '', note: '' };
const rupiah = (t: string) => formatRupiah(Number(t));

// Buka dan tutup shift. Yang menghitung uang tidak diberi tahu angka seharusnya, supaya hitungannya jujur;
// selisihnya hanya terlihat owner di Rekap.
// turn bertambah = halamannya ditarik untuk dibaca ulang.
export default function ShiftDesk({ turn, isOwner }: { turn: number; isOwner: boolean }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const { profile } = useAuth();
  const { branch, loaded, reload } = useCafe();
  const branchId = branch?.id;
  const { data: shift, error, load } = useFetched(useCallback(() => fetchMyShift(branchId ?? ''), [branchId]), !!branchId);
  // Shift yang barusan ditutup tetap dipajang dengan cap Keluar sampai kasir berikutnya mulai.
  const [closed, setClosed] = useState<{ shift: OpenShift; out: PunchOut } | null>(null);
  const [closing, setClosing] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(tick);
  }, []);
  useEffect(() => {
    if (turn) load();
  }, [turn, load]);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMsg({ text: '', ok: true });
    let ok = true;
    try {
      await job();
      setMsg({ text: done, ok: true });
      setForm(EMPTY);
      setClosing(false);
    } catch (e) {
      ok = false;
      setMsg({ text: cafeError(e), ok });
    }
    // Gagal pun dibaca ulang: bisa jadi kasir lain sudah lebih dulu membuka atau menutupnya.
    await load();
    setBusy(false);
    return ok;
  };
  const open = async () => {
    if (branchId && (await run(() => openShift(branchId, Number(form.opening)), 'Shift dibuka. Selamat bekerja!'))) setClosed(null);
  };
  const close = async () => {
    if (!shift || !(await confirmAction('Tutup shift?', `Uang fisik ${rupiah(form.cash)}, nontunai ${rupiah(form.nonCash)}. Setelah ditutup angkanya tidak bisa diubah.`, 'Tutup shift'))) return;
    const out = { at: new Date().toISOString(), name: profile?.nickname?.trim() || profile?.full_name?.trim() || 'Kamu' };
    if (await run(() => closeShift(shift.id, Number(form.cash), Number(form.nonCash), form.note), isOwner ? 'Shift ditutup. Selisihnya ada di Rekap kas.' : 'Shift ditutup. Rekapnya sudah masuk ke owner.')) setClosed({ shift, out });
  };

  if (shift === undefined) {
    const lost = loaded && !branch ? 'Data kafenya belum dimuat.' : error;
    return <Waiting ready={false} error={lost} onRetry={branch ? load : reload} what="Shift" heights={[104, 130]} />;
  }
  const done = !shift && closed;
  return (
    <View>
      <PunchClock shift={shift ?? closed?.shift ?? null} out={done ? done.out : null} now={now} />
      <Notice text={error || msg.text} ok={!error && msg.ok} />
      {shift ? (
        <Brutal innerStyle={styles.card} style={styles.desk}>
          <Text style={styles.title}>{`Sudah berjalan ${elapsed(now - new Date(shift.opened_at).getTime())}`}</Text>
          {!closing && (
            <>
              <Text style={styles.text}>Hitung uang di laci sebelum menutup shift.</Text>
              <Btn title="Tutup shift" icon="log-out" bg={Fixed.pink} style={styles.action} onPress={() => setClosing(true)} />
            </>
          )}
          <Reveal open={closing}>
            <View style={styles.form}>
              <MoneyField label="Uang fisik di laci sekarang" value={form.cash} onChange={(cash) => set({ cash })} hint="Semua uang kertas dan koin, termasuk modal awal." />
              <MoneyField label="Dibayar nontunai selama shift" value={form.nonCash} onChange={(nonCash) => set({ nonCash })} hint="QRIS atau transfer yang kamu terima. Isi 0 kalau tidak ada." />
              <Field label="Catatan untuk shift berikutnya (opsional)" value={form.note} onChangeText={(note) => set({ note })} maxLength={300} multiline placeholder="Contoh: Susu oat tinggal 1 kotak." />
              <Btn title="Tutup shift" icon="log-out" bg={Fixed.pink} busy={busy} disabled={form.cash === '' || form.nonCash === ''} style={styles.action} onPress={close} />
              <Btn title="Batal" small bg={Senja.field} disabled={busy} style={{ marginTop: 12 }} onPress={() => setClosing(false)} />
            </View>
          </Reveal>
        </Brutal>
      ) : done ? (
        <Btn title="Mulai shift berikutnya" icon="refresh" style={styles.desk} onPress={() => { setClosed(null); setMsg({ text: '', ok: true }); }} />
      ) : (
        <Brutal innerStyle={styles.card} style={styles.desk}>
          <Text style={styles.title}>Belum ada shift berjalan</Text>
          <Text style={styles.text}>Hitung uang kembalian di laci, lalu tulis jumlahnya.</Text>
          <MoneyField label="Modal awal di laci" value={form.opening} onChange={(opening) => set({ opening })} />
          <Btn title="Buka shift" icon="log-in" bg={STAGE.ready} busy={busy} disabled={form.opening === ''} style={styles.action} onPress={open} />
        </Brutal>
      )}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  desk: { marginTop: 10 },
  card: { padding: 14 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '900', color: Senja.title },
  text: { marginTop: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  action: { marginTop: 14 },
  // Ruang bawah untuk bayangan tombolnya: Reveal memotong yang keluar dari kotaknya.
  form: { paddingBottom: 2 },
});
