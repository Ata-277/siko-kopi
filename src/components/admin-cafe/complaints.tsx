import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Reveal } from '@/components/auth-form';
import Bubble from '@/components/bubble';
import { Photo } from '@/components/photo-field';
import { Text } from '@/components/text';
import { Btn, Field, Muted, Notice, Section, Toggle } from '@/components/ui';
import { fadeOut, layoutShift } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { useStyles } from '@/context/theme';
import { Complaint, COMPLAINT_LABEL, cafeError, replyComplaint } from '@/lib/cafe-api';
import { clockWib, pastDay } from '@/lib/cafe-time';

// Lama balasannya tampil sebelum laporannya hilang dari daftar.
export const SENT_MS = 1100;

const sentAt = (iso: string) => `${pastDay(new Date(iso).getTime(), Date.now()).replace(/^(Hari ini|Kemarin)/, (d) => d.toLowerCase())} jam ${clockWib(iso)}`;

// Laporan sebagai obrolan: pelanggan di kiri, balasan kafe di kanan.
export default function Complaints({ list, onDone }: { list: Complaint[]; onDone: () => void }) {
  return (
    <Section title="Laporan pelanggan">
      {list.map((c, i) => (
        <Animated.View key={c.id} layout={layoutShift} exiting={fadeOut} style={i > 0 && { marginTop: 22 }}>
          <Talk complaint={c} order={i} onDone={onDone} />
        </Animated.View>
      ))}
    </Section>
  );
}

function Talk({ complaint: c, order, onDone }: { complaint: Complaint; order: number; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const { isOwner } = useAuth();
  // Yang teratas langsung siap dibalas.
  const [open, setOpen] = useState(order === 0);
  const [reply, setReply] = useState('');
  const [voucher, setVoucher] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await replyComplaint(c.id, reply, voucher);
      setSent(true);
      setOpen(false);
      setTimeout(onDone, SENT_MS);
    } catch (e) {
      setError(cafeError(e));
      setBusy(false);
    }
  };
  return (
    <View>
      <Bubble side="left" bg={Fixed.pink} pop={order} style={styles.theirs}>
        <Text style={styles.kind}>{COMPLAINT_LABEL[c.category]}</Text>
        <Text raw style={styles.message}>{c.message}</Text>
        {c.photo && <Photo bucket="laporan" path={c.photo} style={styles.photo} />}
      </Bubble>
      <Muted style={styles.when}>{[c.order?.code, sentAt(c.created_at)].filter(Boolean).join(', ')}</Muted>
      {sent ? (
        <Bubble side="right" bg={STAGE.ready} pop={0} style={styles.ours}>
          <Text raw style={styles.message}>{reply.trim()}</Text>
          <Text style={styles.kind}>{voucher ? 'Terkirim, dengan voucher 1 minuman' : 'Terkirim'}</Text>
        </Bubble>
      ) : (
        !open && <Btn title="Balas" icon="arrow-undo" small style={styles.answer} label={`Balas laporan ${COMPLAINT_LABEL[c.category]}`} onPress={() => setOpen(true)} />
      )}
      <Reveal open={open}>
        <View style={styles.form}>
          <Field label="Balasanmu" value={reply} onChangeText={setReply} multiline maxLength={300} placeholder="Contoh: Maaf ya, silakan ambil gantinya di kasir." />
          {isOwner && <View style={{ marginTop: 12 }}><Toggle title="Sertakan voucher gratis 1 minuman" value={voucher} onChange={setVoucher} /></View>}
          <Notice text={error} />
          <Btn title="Kirim balasan" icon="send" bg={STAGE.ready} busy={busy} disabled={reply.trim().length < 3} style={{ marginTop: 12 }} onPress={send} />
        </View>
      </Reveal>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  theirs: { maxWidth: '92%' },
  ours: { maxWidth: '92%', marginTop: 12 },
  kind: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Fixed.ink },
  message: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: Fixed.ink },
  photo: { width: 220, height: 150, marginTop: 8, marginBottom: 4 },
  when: { marginTop: 6, marginLeft: 12, color: Senja.inkSoft },
  answer: { alignSelf: 'flex-end', marginTop: 10 },
  // Ruang bawah untuk bayangan tombolnya: Reveal memotong yang keluar dari kotaknya.
  form: { paddingBottom: 6 },
});
