import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import CodeTape from '@/components/admin-more/code-tape';
import { AuthTabs, Reveal } from '@/components/auth-form';
import Brutal from '@/components/brutal';
import Fold from '@/components/fold';
import MoneyField from '@/components/money-field';
import { SwitchTrack } from '@/components/switch-row';
import { Text } from '@/components/text';
import { Btn, Field, Muted, Notice, Screen, Section } from '@/components/ui';
import Waiting from '@/components/waiting';
import { fadeIn, layoutShift, Motion } from '@/constants/motion';
import { Fixed, Palette, STAGE } from '@/constants/senja';
import { useStyles } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { useFetched } from '@/hooks/use-fetched';
import { useWanted } from '@/hooks/use-wanted';
import { promoSentence, promoState } from '@/lib/back-office';
import { addPromoCode, cafeError, fetchPromoCodes, PromoCode, setPromoActive } from '@/lib/cafe-api';

const KINDS: PromoCode['kind'][] = ['percent', 'amount'];
const EMPTY = { code: '', description: '', value: '', max: '', min: '', uses: '', days: '' };
const digits = (s: string) => s.replace(/\D/g, '');
const worth = (p: Pick<PromoCode, 'kind' | 'value'>) => (p.kind === 'percent' ? `${p.value}%` : formatRupiah(p.value));

export default function AdminPromo() {
  const { data: list, error, load } = useFetched(fetchPromoCodes);
  const now = Date.now();
  const usable = (list ?? []).filter((p) => promoState(p, now) !== 'expired');
  const expired = (list ?? []).filter((p) => promoState(p, now) === 'expired');
  return (
    <Screen staged title="Kode promo" onRefresh={load}>
      <Waiting ready={!!list} error={error} onRetry={load} what="Kode" heights={[150, 150]} />
      {list && usable.length === 0 && <Brutal innerStyle={{ padding: 14 }}><Muted>Belum ada kode yang bisa dipakai. Buat satu di bawah.</Muted></Brutal>}
      {usable.map((p) => <Animated.View key={p.code} layout={layoutShift} entering={fadeIn}><Code promo={p} now={now} source={list} onChanged={load} /></Animated.View>)}
      {expired.length > 0 && (
        <Fold title={`Sudah lewat masanya (${expired.length})`}>
          {expired.map((p) => (
            <View key={p.code} style={{ marginBottom: 14 }}>
              <CodeTape code={p.code} off />
              <Muted style={{ marginTop: 5 }}>{promoSentence(p, now)}</Muted>
            </View>
          ))}
        </Fold>
      )}
      <Create onSaved={load} />
    </Screen>
  );
}

// Seluruh kartunya sakelar: menyala = bisa dipakai pelanggan.
function Code({ promo: p, now, source, onChanged }: { promo: PromoCode; now: number; source: unknown; onChanged: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const active = useWanted(p.is_active, source);
  const on = active.shown;
  const flip = async () => {
    if (await active.run(() => setPromoActive(p.code, !on), !on)) onChanged();
  };
  const ink = on && { color: Fixed.ink };
  return (
    <View style={{ marginBottom: 14 }}>
      <Brutal bg={on ? Fixed.pink : undefined}>
        <Pressable onPress={flip} accessibilityRole="switch" aria-checked={on} accessibilityLabel={`Kode ${p.code}, potongan ${worth(p)}`} accessibilityHint={on ? 'Matikan supaya tidak bisa dipakai' : 'Nyalakan supaya bisa dipakai'} style={({ pressed }) => [styles.code, pressed && { opacity: 0.8 }]}>
          <View style={styles.top}>
            <Text raw style={[styles.worth, ink]}>{worth(p)}</Text>
            <Text style={[styles.state, ink]}>{on ? 'Berlaku' : 'Mati'}</Text>
            <SwitchTrack value={on} />
          </View>
          <CodeTape code={p.code} off={!on} />
          <Text raw style={[styles.desc, ink]}>{p.description}</Text>
          <Text style={[styles.terms, ink]}>{promoSentence(p, now)}</Text>
        </Pressable>
      </Brutal>
      <Notice text={active.error} />
    </View>
  );
}

function Create({ onSaved }: { onSaved: () => Promise<void> }) {
  const styles = useStyles(makeStyles);
  const [kind, setKind] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [limits, setLimits] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const percent = KINDS[kind] === 'percent';
  const value = Number(form.value);
  const days = Number(form.days);
  const promo: PromoCode = {
    code: form.code, description: form.description.trim(), kind: KINDS[kind], value,
    max_discount: (percent && Number(form.max)) || null, min_total: Number(form.min), max_uses: Number(form.uses) || null,
    expires_at: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null, is_active: true,
  };
  const worthOk = value > 0 && (!percent || value <= 100);
  // Yang masih kurang, supaya tombol yang mati tidak membingungkan.
  const missing = form.code.length < 3 ? 'Tulis kodenya dulu, minimal 3 huruf atau angka.' : !worthOk ? (percent ? 'Isi diskonnya, 1 sampai 100.' : 'Isi potongannya.') : promo.description.length < 3 ? 'Tulis keterangannya untuk pelanggan.' : '';

  const save = async () => {
    setBusy(true);
    setMsg({ text: '', ok: true });
    try {
      await addPromoCode(promo);
      setMsg({ text: `Kode ${form.code} sudah bisa dipakai pelanggan.`, ok: true });
      setForm(EMPTY);
      setLimits(false);
      await onSaved();
    } catch (e) {
      setMsg({ text: cafeError(e), ok: false });
    }
    setBusy(false);
  };

  return (
    <Section title="Buat kode baru">
      <Brutal innerStyle={styles.create}>
        <LabelMaker code={form.code} />
        <Field label="Kode" value={form.code} onChangeText={(t) => set({ code: t.toUpperCase().replace(/[^A-Z0-9]/g, '') })} autoCapitalize="characters" autoCorrect={false} maxLength={15} placeholder="PAGI10" />
        <View style={{ marginTop: 14 }}><AuthTabs small labels={['Persen', 'Rupiah']} index={kind} onChange={(i) => { setKind(i); set({ value: '', max: '' }); }} /></View>
        {percent ? <Field label="Diskon (%)" value={form.value} onChangeText={(v) => set({ value: digits(v) })} keyboardType="number-pad" maxLength={3} placeholder="10" /> : <MoneyField label="Potongan" value={form.value} onChange={(v) => set({ value: v })} digits={6} />}
        <Field label="Keterangan untuk pelanggan" value={form.description} onChangeText={(description) => set({ description })} maxLength={80} placeholder="Diskon 10% sebelum jam 10" />
        {!limits && <Btn title="Tambah batasan" icon="options" small bg={Fixed.lilac} style={styles.more} onPress={() => setLimits(true)} />}
        <Reveal open={limits}>
          <View>
            <Muted style={styles.limits}>Semuanya opsional. Kosong berarti tanpa batas.</Muted>
            {percent && <MoneyField label="Potongan paling banyak" value={form.max} onChange={(max) => set({ max })} digits={6} />}
            <MoneyField label="Belanja minimal" value={form.min} onChange={(min) => set({ min })} digits={7} />
            <Field label="Bisa dipakai berapa kali" value={form.uses} onChangeText={(v) => set({ uses: digits(v) })} keyboardType="number-pad" maxLength={5} placeholder="50" hint="Dihitung dari semua pelanggan. Tiap akun tetap hanya sekali." />
            <Field label="Berlaku berapa hari" value={form.days} onChangeText={(v) => set({ days: digits(v) })} keyboardType="number-pad" maxLength={3} placeholder="7" />
          </View>
        </Reveal>
        {worthOk && (
          <View style={styles.check} accessibilityLiveRegion="polite">
            <Text style={styles.checkText}>{promoSentence(promo, Date.now())}</Text>
          </View>
        )}
        <Notice text={msg.text} ok={msg.ok} />
        <Btn title="Simpan kode" icon="pricetag" bg={STAGE.ready} style={{ marginTop: 14 }} busy={busy} disabled={!!missing} onPress={save} />
        {!!missing && form.code !== '' && <Muted style={{ marginTop: 8 }}>{missing}</Muted>}
      </Brutal>
    </Section>
  );
}

// Mesin label: piringnya berputar ke huruf yang baru diketik, dan pitanya keluar di kanan.
function LabelMaker({ code }: { code: string }) {
  const styles = useStyles(makeStyles);
  const turn = useSharedValue(0);
  const last = useRef(code);
  useEffect(() => {
    if (last.current === code) return;
    last.current = code;
    turn.value = withSequence(withTiming(-46, { duration: Motion.duration.press, easing: Motion.easeOut, reduceMotion: Motion.reduceMotion }), withSpring(0, Motion.springSoft));
  }, [code, turn]);
  const dial = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <View style={styles.maker} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.machine}>
        <Animated.View style={[styles.dial, dial]}>
          <View style={styles.notch} />
          <Text raw style={styles.dialText} maxFontSizeMultiplier={1}>{code.slice(-1) || 'A'}</Text>
        </Animated.View>
      </View>
      <View style={{ marginLeft: -3 }}><CodeTape code={code || '     '} live /></View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  code: { padding: 14, paddingTop: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  worth: { flex: 1, fontSize: 32, lineHeight: 40, fontWeight: '900', letterSpacing: -0.8, color: Senja.ink },
  state: { fontSize: 14, lineHeight: 19, fontWeight: '900', color: Senja.ink },
  desc: { marginTop: 9, fontSize: 16, lineHeight: 22, fontWeight: '900', color: Senja.ink },
  terms: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  create: { padding: 14 },
  more: { alignSelf: 'flex-start', marginTop: 16 },
  limits: { marginTop: 18 },
  check: { marginTop: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: Fixed.yellow },
  checkText: { fontSize: 15, lineHeight: 21, fontWeight: '800', color: Fixed.ink },
  maker: { flexDirection: 'row', alignItems: 'center' },
  machine: { zIndex: 1, width: 62, height: 58, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 22, borderBottomLeftRadius: 22, borderTopRightRadius: 8, borderBottomRightRadius: 8, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Fixed.orange },
  dial: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 3, borderColor: Fixed.ink, backgroundColor: Fixed.field },
  dialText: { fontSize: 17, lineHeight: 22, fontWeight: '900', color: Fixed.ink },
  notch: { position: 'absolute', top: -1, width: 5, height: 6, backgroundColor: Fixed.ink },
});
