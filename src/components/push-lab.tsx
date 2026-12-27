import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import Fold from '@/components/fold';
import { Text } from '@/components/text';
import { Btn, Notice } from '@/components/ui';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { getPushToken, PROMO_PAYLOAD, PUSH_UNAVAILABLE_IN_EXPO_GO, sendLocalPromo, sendRemotePromo } from '@/lib/notifications';

const fail = (e: unknown) => ({ text: e instanceof Error ? e.message : String(e), ok: false });

// Alat praktikum push notification (Modul 6): tes promo lokal, token HP ini, kirim lewat Expo, dan isi payload-nya.
export default function PushLab() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'token' | 'remote' | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const testLocal = async () => {
    const ok = await sendLocalPromo(5);
    setMsg(ok ? { text: 'Promo muncul 5 detik lagi. Ketuk notifnya untuk membuka Caramel Macchiato.', ok } : { text: 'Izin notifikasi belum diberikan', ok });
  };
  const fetchToken = async () => {
    setBusy('token');
    try {
      setToken(await getPushToken());
      setMsg(null);
    } catch (e) {
      setMsg(fail(e));
    } finally {
      setBusy(null);
    }
  };
  const sendRemote = async () => {
    setBusy('remote');
    try {
      await sendRemotePromo(token);
      setMsg({ text: 'Expo Push Server menerima promo. Tunggu notifnya masuk.', ok: true });
    } catch (e) {
      setMsg(fail(e));
    } finally {
      setBusy(null);
    }
  };

  const payload = JSON.stringify({ to: token || 'ExponentPushToken[...]', title: PROMO_PAYLOAD.title, body: PROMO_PAYLOAD.body, data: PROMO_PAYLOAD.data }, null, 2);

  return (
    <Fold box title="Alat uji push" icon="flask-outline" style={{ marginTop: 32 }}>
      <Text style={styles.text}>Tes promo lokal: notifnya muncul 5 detik lagi, ketuk untuk membuka menunya.</Text>
      <Btn title="Tes promo lokal" icon="pricetag" bg={Senja.yellow} style={styles.btn} onPress={testLocal} />
      {PUSH_UNAVAILABLE_IN_EXPO_GO ? (
        <View style={styles.note}>
          <Ionicons name="information-circle" size={18} color={Senja.ink} />
          <Text style={[styles.text, { flex: 1 }]}>Push dari server butuh development build. Expo Go Android sudah tidak mendukungnya sejak SDK 53.</Text>
        </View>
      ) : (
        <>
          <Btn title={token ? 'Token push terdaftar' : 'Daftarkan HP ini'} icon="key" bg={Senja.peach} style={styles.btn} busy={busy === 'token'} onPress={fetchToken} />
          {token !== '' && (
            <>
              <Text raw style={styles.token} selectable>{token}</Text>
              <Btn title="Bagikan token" icon="share-social-outline" bg={Senja.field} style={styles.btn} onPress={() => Share.share({ message: token })} />
              <Btn title="Kirim promo lewat Expo" icon="paper-plane" style={styles.btn} busy={busy === 'remote'} onPress={sendRemote} />
            </>
          )}
        </>
      )}
      {msg && <Notice text={msg.text} ok={msg.ok} />}
      <Text style={[styles.text, { marginTop: 16 }]}>Payload untuk expo.dev/notifications. Saat diketuk, notifnya membuka /product/7.</Text>
      <Text raw style={styles.code} selectable>{payload}</Text>
    </Fold>
  );
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
const makeStyles = (Senja: Palette) => StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: Senja.ink },
  btn: { marginTop: 10, marginRight: 4 },
  note: { flexDirection: 'row', gap: 8, marginTop: 12 },
  token: { marginTop: 12, padding: 10, borderRadius: 8, borderWidth: 2, borderColor: Senja.ink, backgroundColor: Senja.field, fontFamily: mono, fontSize: 12, color: Senja.ink },
  code: { marginTop: 8, padding: 12, borderRadius: 8, backgroundColor: Fixed.purple, fontFamily: mono, fontSize: 12, lineHeight: 18, color: Fixed.yellow },
});
