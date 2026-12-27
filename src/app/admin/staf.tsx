import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Apron, { EmptyHook } from '@/components/admin-more/apron';
import { Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Btn, Field, Notice, Screen, Section } from '@/components/ui';
import Waiting from '@/components/waiting';
import { fadeOut, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useAuth } from '@/context/auth-context';
import { usePalette, useStyles } from '@/context/theme';
import { useFetched } from '@/hooks/use-fetched';
import { usePartSeen } from '@/hooks/use-seen';
import { fetchStaff, setStaff, StaffAccount } from '@/lib/admin-api';
import { cafeError } from '@/lib/cafe-api';
import { confirmAction } from '@/lib/confirm';
import { routes } from '@/lib/routes';

const CLOTH = [Fixed.lilac, STAGE.ready, Fixed.pink, STAGE.delivery, Fixed.orange];
const SCALE = 0.62;
// Kotak "tambah" di antara celemek; id akun asli selalu berupa uuid.
const ADD = 'tambah';

const CAN = ['Antrean pesanan', 'Stok cepat', 'Buka/tutup sementara', 'Balas laporan', 'Jawab reservasi', 'Shift kasir'];
const CANNOT = ['Lihat omzet', 'Ubah harga atau menu', 'Kode promo dan acara', 'Audit log'];

// Deretan celemek di belakang bar. Diberi akses = dapat celemek, dicabut = pakunya kosong lagi.
export default function AdminStaffScreen() {
  const { isOwner } = useAuth();
  const { data: list, error, load } = useFetched(fetchStaff, isOwner);
  const [picked, setPicked] = useState<string | null>(null);
  const [msg, setMsg] = useState({ text: '', ok: true });
  if (!isOwner) return <Redirect href={routes.admin} />;

  const person = list?.find((a) => a.id === picked);
  const change = async (email: string, on: boolean) => {
    setMsg({ text: '', ok: true });
    try {
      await setStaff(email, on);
      setMsg({ text: on ? `${email} sekarang staff. Minta dia keluar dari aplikasi, lalu masuk lagi.` : `Akses ${email} sudah dicabut.`, ok: true });
      setPicked(null);
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    await load();
  };
  return (
    <Screen staged title="Akun staff" onRefresh={load}>
      <Waiting ready={!!list} error={error} onRetry={load} what="Akun" heights={[190, 90]} />
      {list && <Rack list={list} picked={picked} onPick={(id) => { setMsg({ text: '', ok: true }); setPicked(picked === id ? null : id); }} />}
      {list && (
        <View>
          <Notice text={msg.text} ok={msg.ok} />
          <Reveal open={!!person || picked === ADD}>
            <View style={{ paddingTop: 14, paddingBottom: 4 }}>
              {person ? <Person key={person.id} person={person} onRemove={() => change(person.email, false)} /> : <Hire onHire={(email) => change(email, true)} />}
            </View>
          </Reveal>
        </View>
      )}
      <Rights />
    </Screen>
  );
}

function Rack({ list, picked, onPick }: { list: StaffAccount[]; picked: string | null; onPick: (id: string) => void }) {
  const styles = useStyles(makeStyles);
  let staff = 0;
  return (
    <View style={styles.wall}>
      <View style={styles.row}>
        {list.map((a, i) => (
          <Animated.View key={a.id} style={styles.slot} layout={layoutShift} exiting={fadeOut}>
            <Peg on={picked === a.id} dim={picked !== null && picked !== a.id} label={`${a.name}, ${a.is_owner ? 'owner' : 'staff'}`} onPress={() => onPick(a.id)}>
              <Apron color={a.is_owner ? Fixed.yellow : CLOTH[staff++ % CLOTH.length]} name={a.name} scale={SCALE} order={i} />
              <Text raw style={styles.name} numberOfLines={1}>{a.name}</Text>
              <Text style={styles.role}>{a.is_owner ? 'Owner' : 'Staff'}</Text>
            </Peg>
          </Animated.View>
        ))}
        <Animated.View style={styles.slot} layout={layoutShift}>
          <Peg on={picked === ADD} dim={picked !== null && picked !== ADD} label="Tambah staff" onPress={() => onPick(ADD)}>
            <EmptyHook scale={SCALE} />
            <Text style={styles.name}>Tambah</Text>
            <Text style={styles.role}>staff baru</Text>
          </Peg>
        </Animated.View>
      </View>
    </View>
  );
}

// Yang dipilih terangkat dari dinding, yang lain meredup.
function Peg({ on, dim, label, onPress, children }: { on: boolean; dim: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const press = useSharedValue(0);
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.value * 0.06 }] }));
  return (
    <Pressable onPress={onPress} onPressIn={() => { press.value = withSpring(1, Motion.springPress); }} onPressOut={() => { press.value = withSpring(0, Motion.springPress); }} accessibilityRole="button" accessibilityLabel={label} aria-expanded={on} style={[styles.peg, on && styles.pegOn, dim && { opacity: 0.5 }]}>
      <Animated.View style={[{ alignItems: 'center' }, lift]}>{children}</Animated.View>
    </Pressable>
  );
}

function Person({ person: a, onRemove }: { person: StaffAccount; onRemove: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (!(await confirmAction('Cabut akses staff?', `${a.name} (${a.email}) kembali menjadi pelanggan biasa dan langsung kehilangan akses admin.`, 'Cabut'))) return;
    setBusy(true);
    await onRemove();
    setBusy(false);
  };
  return (
    <Brutal innerStyle={styles.card}>
      <Text raw style={styles.who}>{a.name}</Text>
      <Text raw style={styles.email} selectable>{a.email}</Text>
      {a.is_owner ? <Text style={styles.text}>Owner tidak bisa dicabut dari sini.</Text> : <Btn title="Cabut akses" icon="person-remove" small bg={Fixed.pink} busy={busy} label={`Cabut akses ${a.name}`} style={styles.action} onPress={remove} />}
    </Brutal>
  );
}

function Hire({ onHire }: { onHire: (email: string) => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const target = email.trim().toLowerCase();
  const hire = async () => {
    if (!(await confirmAction('Jadikan staff?', `${target} akan bisa menerima pesanan dan mengatur stok. Akun ini tidak bisa lagi dipakai belanja sebagai pelanggan.`, 'Jadikan staff'))) return;
    setBusy(true);
    await onHire(target);
    setBusy(false);
  };
  return (
    <Brutal innerStyle={styles.card}>
      <Text style={styles.who}>Staff baru</Text>
      <Text style={styles.text}>Minta dia daftar sendiri dulu di aplikasi, seperti pelanggan biasa. Setelah itu tulis emailnya di sini.</Text>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="nama@email.com" maxLength={120} />
      <Btn title="Jadikan staff" icon="person-add" bg={STAGE.ready} busy={busy} disabled={!/^\S+@\S+\.\S+$/.test(target)} style={styles.action} onPress={hire} />
    </Brutal>
  );
}

function Rights() {
  return (
    <Section title="Yang bisa dilakukan staff">
      <Brutal innerStyle={{ padding: 14, gap: 16 }}>
        <Marks title="Bisa" list={CAN} on />
        <Marks title="Tidak bisa, hanya owner" list={CANNOT} />
      </Brutal>
    </Section>
  );
}

function Marks({ title, list, on }: { title: string; list: string[]; on?: boolean }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const seen = usePartSeen();
  return (
    <View>
      <Text style={styles.marksTitle}>{title}</Text>
      <View style={styles.marks}>
        {list.map((text, i) => (
          <View key={text} style={styles.mark}>
            <PopIn on={seen} order={i / 2}>
              <View style={[styles.dot, { backgroundColor: on ? STAGE.ready : Fixed.pink, borderColor: Senja.ink }]}><Ionicons name={on ? 'checkmark' : 'close'} size={13} color={Fixed.ink} /></View>
            </PopIn>
            <Text style={styles.markText}>{text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  wall: { marginHorizontal: -16, paddingHorizontal: 8, paddingTop: 14, paddingBottom: 10, borderTopWidth: 3, borderBottomWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.peach },
  row: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  slot: { width: '33.33%', alignItems: 'center' },
  peg: { width: '100%', maxWidth: 124, alignItems: 'center', paddingTop: 7, paddingBottom: 7, borderRadius: 12 },
  pegOn: { backgroundColor: 'rgba(255, 255, 255, 0.45)' },
  name: { maxWidth: 104, marginTop: 5, textAlign: 'center', fontSize: 15, lineHeight: 20, fontWeight: '900', color: Fixed.ink },
  role: { fontSize: 13, lineHeight: 17, fontWeight: '700', color: Fixed.ink },
  card: { padding: 14 },
  who: { fontSize: 19, lineHeight: 25, fontWeight: '900', letterSpacing: -0.2, color: Senja.title },
  email: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: Senja.ink },
  text: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  action: { marginTop: 14 },
  marksTitle: { fontSize: 16, lineHeight: 21, fontWeight: '900', color: Senja.ink },
  marks: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 9, marginTop: 9 },
  mark: { flexDirection: 'row', gap: 8, width: '50%', paddingRight: 8 },
  dot: { width: 21, height: 21, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  markText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: Senja.ink },
});
