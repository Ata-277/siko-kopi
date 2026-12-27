import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import Brutal from '@/components/brutal';
import { Fixed, Palette } from '@/constants/senja';
import { usePalette, useStyles } from '@/context/theme';
import { ConfirmRequest, registerConfirmHost } from '@/lib/confirm';

// Dialog konfirmasi di dalam aplikasi (web). confirmText kosong = pesan biasa dengan tombol OK.
export default function ConfirmHost() {
  const Senja = usePalette();
  const styles = useStyles(makeStyles);
  const [req, setReq] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registerConfirmHost(setReq);
    return () => registerConfirmHost(null);
  }, []);

  if (!req) return null;

  const close = (ok: boolean) => {
    req.resolve(ok);
    setReq(null);
  };
  const isMessage = req.confirmText === '';

  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => close(false)}>
      <Pressable style={styles.backdrop} onPress={() => close(false)} accessibilityLabel="Tutup dialog">
        <Pressable style={styles.sheet} onPress={() => {}} accessibilityRole="alert" accessibilityViewIsModal>
          <Text style={styles.title}>{req.title}</Text>
          <Text style={styles.message}>{req.message}</Text>
          <View style={styles.row}>
            {!isMessage && (
              <Brutal bg={Senja.cream} style={{ flex: 1 }} innerStyle={styles.button} label="Batal" onPress={() => close(false)}>
                <Text style={styles.buttonText}>Batal</Text>
              </Brutal>
            )}
            <Brutal bg={isMessage ? Fixed.yellow : Fixed.pink} style={{ flex: 1 }} innerStyle={styles.button} label={isMessage ? 'OK' : req.confirmText} onPress={() => close(true)}>
              <Text style={[styles.buttonText, { color: Fixed.ink }]}>{isMessage ? 'OK' : req.confirmText}</Text>
            </Brutal>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (Senja: Palette) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(30,16,36,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { width: '100%', maxWidth: 400, padding: 20, borderRadius: 16, borderWidth: 3, borderColor: Senja.ink, backgroundColor: Senja.cream, gap: 8 },
  title: { fontSize: 20, fontWeight: '900', color: Senja.title },
  message: { fontSize: 15, lineHeight: 22, color: Senja.ink },
  row: { flexDirection: 'row', gap: 12, marginTop: 12 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '900', color: Senja.ink },
});
