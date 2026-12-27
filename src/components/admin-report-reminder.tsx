import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import Brutal from '@/components/brutal';
import NumberWheels from '@/components/number-wheels';
import { Btn, Muted, Notice, Section } from '@/components/ui';
import { Fixed } from '@/constants/senja';
import { usePalette } from '@/context/theme';
import { disableAdminReportReminder, getAdminReportReminder, setAdminReportReminder } from '@/lib/notifications';

const clock = (hour: number) => `${String(hour).padStart(2, '0')}.00`;

// Admin: notifikasi lokal harian "cek laporan" di jam pilihan.
export default function AdminReportReminder() {
  const Senja = usePalette();
  // Jam pengingat yang sedang aktif; null = mati.
  const [active, setActive] = useState<number | null>(null);
  const [hour, setHour] = useState(21);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });

  useEffect(() => {
    getAdminReportReminder().then((r) => {
      if (!r) return;
      setActive(r.hour);
      setHour(r.hour);
    });
  }, []);

  if (Platform.OS === 'web') return null;

  const turn = (by: number) => {
    setHour((h) => (h + by + 24) % 24);
    setMsg({ text: '', ok: true });
  };
  // Hasilnya null = notifikasi belum diizinkan.
  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    const text = await work().catch(() => 'gagal');
    if (text === 'gagal') setMsg({ text: 'Pengingat belum tersimpan. Coba lagi.', ok: false });
    else setMsg(text ? { text, ok: true } : { text: 'Notifikasi belum diizinkan. Nyalakan di pengaturan HP, lalu coba lagi.', ok: false });
    setBusy(false);
  };
  const save = () => run(async () => {
    if (!(await setAdminReportReminder(hour, 0))) return null;
    setActive(hour);
    return `Kamu diingatkan tiap hari jam ${clock(hour)}.`;
  });
  const off = () => run(async () => {
    await disableAdminReportReminder();
    setActive(null);
    return 'Pengingat dimatikan.';
  });

  return (
    <Section title="Pengingat cek laporan">
      <Brutal innerStyle={styles.card}>
        <Muted>{active === null ? 'Belum aktif. Pilih jamnya, pengingatnya muncul sebagai notifikasi di HP ini.' : `Aktif tiap hari jam ${clock(active)}.`}</Muted>
        <View style={styles.row}>
          <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.step} label="Satu jam lebih awal" onPress={() => turn(-1)}>
            <Ionicons name="remove" size={22} color={Fixed.ink} />
          </Brutal>
          <NumberWheels text={clock(hour)} size={40} color={Senja.title} label={`Jam ${clock(hour)}`} />
          <Brutal bg={Fixed.yellow} radius={10} offset={3} innerStyle={styles.step} label="Satu jam lebih akhir" onPress={() => turn(1)}>
            <Ionicons name="add" size={22} color={Fixed.ink} />
          </Brutal>
        </View>
        {active !== hour && <Btn title={active === null ? `Ingatkan jam ${clock(hour)}` : `Ganti ke jam ${clock(hour)}`} icon="alarm" busy={busy} onPress={save} />}
        {active !== null && <Btn title="Matikan pengingat" bg={Senja.field} busy={busy} onPress={off} style={active !== hour ? styles.second : undefined} />}
        <Notice text={msg.text} ok={msg.ok} />
      </Brutal>
    </Section>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginVertical: 14 },
  step: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  second: { marginTop: 8 },
});
