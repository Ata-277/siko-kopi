import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import CounterBell from '@/components/counter-bell';
import OrderInbox from '@/components/order-inbox';
import PushLab from '@/components/push-lab';
import RollingNumber from '@/components/rolling-number';
import SubPage, { WallText } from '@/components/sub-page';
import { Text } from '@/components/text';
import { Btn, Notice, SheetTitle } from '@/components/ui';
import { Palette } from '@/constants/senja';
import { useCart } from '@/context/cart-context';
import { useConfig } from '@/context/config-context';
import { useT } from '@/context/language';
import { usePalette, useStyles } from '@/context/theme';
import { DailyReminder, disableDailyReminder, ensureNotificationsReady, getDailyReminder, getPermissionStatus, setDailyReminder } from '@/lib/notifications';
import { routes } from '@/lib/routes';

const pad2 = (n: number) => String(n).padStart(2, '0');

export default function NotificationCenterScreen() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const [granted, setGranted] = useState(false);
  // Pernah ditolak: Android tidak akan menampilkan pertanyaannya lagi, jadi jalannya lewat pengaturan HP.
  const [blocked, setBlocked] = useState(false);
  const [unread, setUnread] = useState(0);
  const lastOrder = useCart().orders[0]?.code;
  const { feature } = useConfig();

  useFocusEffect(
    useCallback(() => {
      getPermissionStatus().then((status) => setGranted(status === 'granted'));
    }, []),
  );

  const ask = async () => {
    if (blocked) return Linking.openSettings();
    const ok = await ensureNotificationsReady();
    setGranted(ok);
    setBlocked(!ok);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
  };

  const web = Platform.OS === 'web';
  const bell = granted
    ? { title: 'Notifikasi aktif', text: 'Kami bunyikan begitu kopimu siap.' }
    : web
      ? { title: 'Belnya ada di HP', text: 'Buka Siko Kopi di HP supaya dapat kabar pesanan.' }
      : blocked
        ? { title: 'Izinnya terkunci', text: 'Buka pengaturan HP, lalu nyalakan Notifikasi untuk Siko Kopi.' }
        : { title: 'Notifikasi mati', text: 'Nyalakan supaya kamu tahu kapan kopimu siap diambil.' };

  return (
    <SubPage
      title="Notifikasi"
      wall={
        <View style={styles.bell}>
          <CounterBell on={granted || web} unread={unread} />
          <WallText {...bell} style={{ flex: 1 }}>
            {!granted && !web && <Btn title={blocked ? 'Buka pengaturan' : 'Nyalakan'} small style={styles.left} onPress={ask} />}
          </WallText>
        </View>
      }>
      <OrderInbox onUnread={setUnread} />

      {lastOrder && (
        <Pressable onPress={() => router.push(routes.order(lastOrder))} accessibilityRole="button" accessibilityLabel={t(`Lacak pesanan terakhir ${lastOrder}`)} style={({ pressed }) => [styles.last, pressed && { opacity: 0.6 }]}>
          <Text style={styles.lastText}>{`Pesanan terakhir ${lastOrder}`}</Text>
          <Ionicons name="chevron-forward" size={20} color={Senja.ink} />
        </Pressable>
      )}

      {feature('dailyReminder') && <Reminder onAllowed={() => setGranted(true)} />}
      {feature('promoPush') && <PushLab />}
    </SubPage>
  );
}

// Jam weker ngopi. Tulisan tombolnya selalu menyebut jam yang akan dipasang.
function Reminder({ onAllowed }: { onAllowed: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [reminder, setReminder] = useState<DailyReminder | null>(null);
  const [hour, setHour] = useState(9);
  const [minute, setMinute] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      getDailyReminder().then((r) => {
        setReminder(r);
        if (!r) return;
        setHour(r.hour);
        setMinute(r.minute);
      });
    }, []),
  );

  const save = async () => {
    setBusy(true);
    const r = await setDailyReminder(hour, minute);
    setBusy(false);
    setError(r ? '' : 'Nyalakan notifikasi dulu, tombolnya ada di atas.');
    if (!r) return;
    setReminder(r);
    onAllowed();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };
  const turnOff = async () => {
    await disableDailyReminder();
    setReminder(null);
  };

  const time = `${pad2(hour)}.${pad2(minute)}`;
  const saved = !!reminder && reminder.hour === hour && reminder.minute === minute;
  return (
    <View>
      <SheetTitle>Pengingat ngopi</SheetTitle>
      <Text style={styles.text}>{reminder ? `Berbunyi tiap hari jam ${pad2(reminder.hour)}.${pad2(reminder.minute)}.` : 'Pilih jam ngopimu, nanti kami ingatkan tiap hari.'}</Text>
      <View style={styles.clock}>
        <Dial value={hour} unit="jam" onPlus={() => setHour((hour + 1) % 24)} onMinus={() => setHour((hour + 23) % 24)} />
        <Text raw style={styles.colon}>.</Text>
        <Dial value={minute} unit="menit" onPlus={() => setMinute((minute + 15) % 60)} onMinus={() => setMinute((minute + 45) % 60)} />
      </View>
      {!saved && <Btn title={reminder ? `Ganti ke jam ${time}` : `Ingatkan tiap hari jam ${time}`} style={{ marginTop: 14, marginRight: 4 }} busy={busy} onPress={save} />}
      {reminder && <Btn title="Matikan pengingat" bg={Senja.field} style={{ marginTop: 10, marginRight: 4 }} onPress={turnOff} />}
      <Notice text={error} />
    </View>
  );
}

function Dial({ value, unit, onPlus, onMinus }: { value: number; unit: string; onPlus: () => void; onMinus: () => void }) {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const t = useT();
  const step = (name: 'remove' | 'add', label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t(label)} style={({ pressed }) => [styles.step, pressed && { backgroundColor: Senja.yellow }]}>
      <Ionicons name={name} size={22} color={Senja.ink} />
    </Pressable>
  );
  return (
    <View style={styles.dial}>
      <View style={styles.face}><RollingNumber value={value} format={pad2} style={styles.digits} accessibilityLabel={`${unit} ${pad2(value)}`} /></View>
      <View style={styles.steps}>
        {step('remove', `Kurangi ${unit}`, onMinus)}
        <View style={styles.split} />
        {step('add', `Tambah ${unit}`, onPlus)}
      </View>
    </View>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  bell: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  left: { alignSelf: 'flex-start', marginTop: 12 },
  last: { flexDirection: 'row', alignItems: 'center', minHeight: 54, marginTop: 12, borderTopWidth: 2, borderBottomWidth: 2, borderColor: Senja.faint },
  lastText: { flex: 1, fontSize: 16, fontWeight: '900', color: Senja.ink },
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  clock: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12, marginRight: 4 },
  colon: { fontSize: 52, lineHeight: 74, fontWeight: '900', color: Senja.ink },
  dial: { flex: 1, borderRadius: 12, borderWidth: 3, borderColor: Senja.ink, overflow: 'hidden', backgroundColor: Senja.field },
  face: { height: 78, alignItems: 'center', justifyContent: 'center' },
  digits: { fontSize: 56, lineHeight: 64, fontWeight: '900', letterSpacing: -1, color: Senja.ink, fontVariant: ['tabular-nums'] },
  steps: { flexDirection: 'row', height: 48, borderTopWidth: 3, borderColor: Senja.ink },
  step: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  split: { width: 3, backgroundColor: Senja.ink },
});
