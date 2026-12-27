import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';

import { AuthInput, Reveal, SwapText } from '@/components/auth-form';
import PickGrid from '@/components/pick-grid';
import TearCalendar from '@/components/tear-calendar';
import { Text } from '@/components/text';
import { Btn, Notice, SheetTitle } from '@/components/ui';
import { Motion } from '@/constants/motion';
import { Fixed, Palette } from '@/constants/senja';
import { useT } from '@/context/language';
import { usePalette, useStyles, useThemeMode } from '@/context/theme';
import { formatRupiah } from '@/data/products';
import { cafeError } from '@/lib/cafe-api';
import { MONTH_NAMES } from '@/lib/cafe-time';
import { confirmAction } from '@/lib/confirm';
import { CHECKIN_DAYS, checkInDays, Daily, dailyCheckIn, setBirthday } from '@/lib/rewards';

// Tergantung di dinding, di bawah kartu stempel. Dindingnya selalu cerah, jadi warnanya tetap.
export function CheckIn({ daily, onDone }: { daily: Daily; onDone: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [tearing, setTearing] = useState(false);
  const [error, setError] = useState('');
  const t = useT();
  const filled = checkInDays(daily);
  const left = CHECKIN_DAYS - filled;
  const prize = formatRupiah(5000);
  const onTorn = useCallback(() => setTearing(false), []);

  const checkIn = async () => {
    setBusy(true);
    setError('');
    try {
      await dailyCheckIn();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await onDone();
      setTearing(true);
    } catch (e) {
      setError(cafeError(e));
    } finally {
      setBusy(false);
    }
  };

  const text = daily.checked_in
    ? left === 0 ? `Voucher ${prize} sudah masuk dompet. Besok mulai lagi dari hari pertama.` : `Besok hari ke-${filled + 1}. Lewat sehari, mulai lagi dari awal.`
    : left === 1 ? `Hari terakhir! Dapat voucher ${prize}.`
    : filled === 0 ? `${CHECKIN_DAYS} hari berturut-turut, dapat voucher ${prize}.` : `${left} hari lagi, voucher ${prize}.`;

  return (
    <View style={styles.checkIn}>
      <View style={{ zIndex: 1 }}><TearCalendar torn={daily.checked_in} tearing={tearing} onTorn={onTorn} /></View>
      <View style={styles.side}>
        <View accessibilityLiveRegion="polite">
          <SwapText heading style={styles.title} text={daily.checked_in ? 'Sudah check-in' : 'Check-in hari ini'} />
          <SwapText style={styles.text} text={text} />
        </View>
        <View style={styles.days} accessible accessibilityLabel={t(`${filled} dari ${CHECKIN_DAYS} hari`)}>
          {Array.from({ length: CHECKIN_DAYS }, (_, i) => (
            <Day key={i} done={i < filled} next={i === filled && !daily.checked_in} prize={i === CHECKIN_DAYS - 1} />
          ))}
        </View>
        {!daily.checked_in && <Btn title="Check-in" busy={busy} style={{ marginTop: 12, marginRight: 4 }} onPress={checkIn} />}
        <Notice text={error} />
      </View>
    </View>
  );
}

// Hari ini berdenyut selama belum check-in; begitu terisi, centangnya meletup.
function Day({ done, next, prize }: { done: boolean; next: boolean; prize: boolean }) {
  const size = useSharedValue(1);
  const wasDone = useRef(done);
  useEffect(() => {
    if (done && !wasDone.current) {
      size.value = 0.5;
      size.value = withSpring(1, Motion.springSoft);
    } else if (next) {
      size.value = withRepeat(withTiming(1.12, { duration: 700, easing: Motion.easeInOut, reduceMotion: Motion.reduceMotion }), -1, true, undefined, Motion.reduceMotion);
    } else {
      size.value = 1;
    }
    wasDone.current = done;
    return () => cancelAnimation(size);
  }, [done, next, size]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  return (
    <Animated.View style={[styles.day, done ? styles.dayDone : next && styles.dayNext, style]}>
      {(done || prize) && <Ionicons name={done ? 'checkmark' : 'gift'} size={13} color={Fixed.ink} />}
    </Animated.View>
  );
}

export function Birthday({ daily, onDone }: { daily: Daily; onDone: () => Promise<unknown> }) {
  const Senja = usePalette();
  const themed = useStyles(makeStyles);
  const dark = useThemeMode() === 'dark';
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState<number | null>(null);
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Tahun kabisat, supaya 29 Februari tetap bisa diisi.
  const last = month ? new Date(2024, month, 0).getDate() : 31;
  const wrong = day !== '' && (Number(day) < 1 || Number(day) > last)
    ? month && Number(day) > last ? `${t(MONTH_NAMES[month - 1])} cuma sampai tanggal ${last}.` : 'Isi tanggal 1 sampai 31.'
    : null;

  const save = async () => {
    if (!month) return;
    if (!(await confirmAction('Simpan tanggal ini?', `${Number(day)} ${t(MONTH_NAMES[month - 1])}. Tanggal ulang tahun hanya bisa diisi sekali.`, 'Simpan'))) return;
    setBusy(true);
    setError('');
    try {
      await setBirthday(month, Number(day));
      await onDone();
    } catch (e) {
      setError(cafeError(e));
    } finally {
      setBusy(false);
    }
  };

  if (daily.birthday) {
    const date = `${Number(daily.birthday.slice(3))} ${t(MONTH_NAMES[Number(daily.birthday.slice(0, 2)) - 1])}`;
    return (
      <View>
        <SheetTitle>{`Ulang tahunmu ${date}`}</SheetTitle>
        <Text style={themed.text}>Buka aplikasi di hari itu atau sampai 6 hari sesudahnya, gratis 1 minuman masuk dompet.</Text>
      </View>
    );
  }
  return (
    <View>
      <SheetTitle>Ulang tahunmu kapan?</SheetTitle>
      <Text style={themed.text}>Tiap tahun kami kasih gratis 1 minuman. Cukup tanggal dan bulan.</Text>
      {!open && <Btn title="Isi tanggal" bg={dark ? Fixed.pink : Senja.field} style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => setOpen(true)} />}
      <Reveal open={open}>
        <AuthInput label="Tanggal" value={day} onChangeText={(text) => setDay(text.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="1 sampai 31" error={wrong} />
        <Text style={themed.label}>Bulan</Text>
        <PickGrid columns={4} value={month} onPick={setMonth} options={MONTH_NAMES.map((m, k) => ({ key: k + 1, label: t(m).slice(0, 3), full: m }))} />
        <Btn title="Simpan ulang tahun" style={{ marginTop: 14, marginRight: 4, marginBottom: 6 }} busy={busy} disabled={!month || day === '' || !!wrong} onPress={save} />
      </Reveal>
      <Notice text={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  checkIn: { flexDirection: 'row', gap: 18, marginTop: 20, marginLeft: 3 },
  side: { flex: 1 },
  title: { fontSize: 21, lineHeight: 26, fontWeight: '900', letterSpacing: -0.3, color: Fixed.ink },
  text: { marginTop: 2, fontSize: 14, lineHeight: 19, fontWeight: '700', color: Fixed.ink },
  days: { flexDirection: 'row', gap: 4, marginTop: 10 },
  day: { flex: 1, maxWidth: 34, aspectRatio: 1, borderRadius: 6, borderWidth: 2, borderColor: Fixed.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: Fixed.field },
  dayDone: { backgroundColor: Fixed.orange },
  dayNext: { backgroundColor: Fixed.yellow, borderStyle: 'dashed' },
});

const makeStyles = (Senja: Palette) => StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  label: { marginTop: 14, marginBottom: 6, fontSize: 14, lineHeight: 20, fontWeight: '900', color: Senja.ink },
});
