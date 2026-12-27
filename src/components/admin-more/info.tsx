import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import OpeningHours from '@/components/admin-more/hours';
import Brutal from '@/components/brutal';
import PopIn from '@/components/pop-in';
import { Text } from '@/components/text';
import { Btn, Field, Notice, Screen, Section } from '@/components/ui';
import Waiting from '@/components/waiting';
import { fadeOut, layoutShift } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useCafe } from '@/context/cafe-context';
import { useStyles } from '@/context/theme';
import { cafeError, CafeInfo, saveCafeInfo } from '@/lib/cafe-api';

const MAX_FACILITIES = 20;
const clean = (s: string) => s.trim() || null;
// 08.. atau +62 8.. atau 62 8.. -> 628..
const phone = (s: string) => {
  const digits = s.replace(/\D/g, '').replace(/^0/, '62');
  return digits || null;
};

export default function AdminInfo() {
  const { branch, info, loaded, reload } = useCafe();
  return (
    <Screen staged title="Jam & info" onRefresh={reload}>
      {!info && <Waiting ready={false} error={loaded ? 'Cek internetmu, lalu coba lagi.' : ''} onRetry={reload} what="Info kafe" heights={[360, 200]} />}
      {info && <OpeningHours key={info.branch_id} info={info} onSaved={reload} />}
      {info && branch && <Details key={`info${info.branch_id}`} info={info} onSaved={reload} />}
    </Screen>
  );
}

// Yang dibaca pelanggan di Info kafe. Disimpan terpisah dari jam buka.
function Details({ info, onSaved }: { info: CafeInfo; onSaved: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [about, setAbout] = useState(info.about ?? '');
  const [address, setAddress] = useState(info.address ?? '');
  const [maps, setMaps] = useState(info.maps_url ?? '');
  const [wa, setWa] = useState((info.whatsapp ?? '').replace(/^62/, '0'));
  const [facilities, setFacilities] = useState(info.facilities);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });

  const next = { about: clean(about), address: clean(address), maps_url: clean(maps), whatsapp: phone(wa), facilities };
  const changed = (Object.keys(next) as (keyof typeof next)[]).some((k) => JSON.stringify(next[k]) !== JSON.stringify(info[k] ?? null));

  const save = async () => {
    if (next.whatsapp && !/^62\d{8,13}$/.test(next.whatsapp)) return setMsg({ text: 'Nomor WhatsApp belum benar. Contoh: 081234567890.', ok: false });
    if (next.maps_url && !/^https:\/\//.test(next.maps_url)) return setMsg({ text: 'Tautan peta harus diawali https://', ok: false });
    setBusy(true);
    setMsg({ text: '', ok: true });
    try {
      await saveCafeInfo(info.branch_id, next);
      await onSaved();
      setMsg({ text: 'Info kafe tersimpan dan tampil ke pelanggan.', ok: true });
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    setBusy(false);
  };

  return (
    <Section title="Info untuk pelanggan">
      <Brutal innerStyle={styles.card}>
        <Field label="Tentang kafe" value={about} onChangeText={setAbout} multiline maxLength={300} placeholder="Contoh: Kedai kecil dengan taman di belakang." />
        <Field label="Alamat" value={address} onChangeText={setAddress} multiline maxLength={200} />
        <Field label="Tautan Google Maps" value={maps} onChangeText={setMaps} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://maps.app.goo.gl/..." hint="Boleh kosong. Petanya dicari dari alamat." />
        <Field label="WhatsApp kasir" value={wa} onChangeText={setWa} keyboardType="phone-pad" placeholder="081234567890" />
        <Facilities list={facilities} onChange={setFacilities} />
        <Notice text={msg.text} ok={msg.ok} />
        <Btn title={changed ? 'Simpan info' : 'Belum ada yang diubah'} icon={changed ? 'checkmark' : undefined} bg={STAGE.ready} busy={busy} disabled={!changed} style={{ marginTop: 16 }} onPress={save} />
      </Brutal>
    </Section>
  );
}

// Satu fasilitas satu label. Koma dan Enter sama-sama menambahkannya.
function Facilities({ list, onChange }: { list: string[]; onChange: (list: string[]) => void }) {
  const styles = useStyles(makeStyles);
  const [text, setText] = useState('');
  const full = list.length >= MAX_FACILITIES;
  const add = (typed: string) => {
    const fresh = typed.split(',').map((f) => f.trim()).filter((f, i, all) => f && !list.includes(f) && all.indexOf(f) === i);
    if (fresh.length) onChange([...list, ...fresh].slice(0, MAX_FACILITIES));
    setText('');
  };
  return (
    <View style={styles.facilities}>
      <Text style={styles.label}>Fasilitas</Text>
      {list.length > 0 && (
        <View style={styles.chips}>
          {list.map((f) => (
            <Animated.View key={f} layout={layoutShift} exiting={fadeOut}>
              <PopIn on>
                <Pressable onPress={() => onChange(list.filter((x) => x !== f))} accessibilityRole="button" accessibilityLabel={`Hapus fasilitas ${f}`} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.6 }]}>
                  <Text raw style={styles.chipText}>{f}</Text>
                  <Ionicons name="close" size={17} color={Fixed.ink} />
                </Pressable>
              </PopIn>
            </Animated.View>
          ))}
        </View>
      )}
      <View style={styles.adder}>
        <View style={{ flex: 1 }}>
          <Field label="Tambah fasilitas" value={text} onChangeText={(t) => (t.includes(',') ? add(t) : setText(t))} onSubmitEditing={() => add(text)} onBlur={() => add(text)} submitBehavior="submit" returnKeyType="done" editable={!full} maxLength={60} placeholder="Wi-Fi 50 Mbps" />
        </View>
        <Btn title="Tambah" small bg={Fixed.lilac} disabled={!text.trim() || full} style={styles.add} onPress={() => add(text)} />
      </View>
      {full && <Text style={styles.full}>Sudah 20 fasilitas. Hapus salah satu untuk menambah yang baru.</Text>}
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  card: { padding: 14, paddingTop: 0 },
  facilities: { marginTop: 18 },
  label: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Senja.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 12, paddingRight: 9, borderRadius: 9, borderWidth: 2, borderColor: Senja.ink, backgroundColor: STAGE.delivery },
  chipText: { flexShrink: 1, fontSize: 14, lineHeight: 19, fontWeight: '800', color: Fixed.ink },
  adder: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  add: { marginBottom: 5 },
  full: { marginTop: 6, fontSize: 13, lineHeight: 18, fontWeight: '700', color: Senja.ink },
});
