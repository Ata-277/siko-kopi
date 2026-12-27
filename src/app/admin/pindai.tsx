import { router } from 'expo-router';
import React, { useState } from 'react';

import QrScanner from '@/components/qr-scanner';
import { Btn, Field, Muted, Notice, Screen, Section } from '@/components/ui';
import { orderFromQr, tableFromQr } from '@/lib/qr';
import { routes } from '@/lib/routes';

// Scan QR pengambilan dari HP pelanggan: langsung membuka pesanannya.
export default function AdminScanScreen() {
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const open = (code: string) => router.replace(routes.adminOrder(Number(code.replace(/\D/g, ''))));
  const onScan = (text: string) => {
    const table = tableFromQr(text);
    if (table) {
      router.replace(routes.adminTable(table.toUpperCase()));
      return true;
    }
    const code = orderFromQr(text);
    if (!code) {
      setError('Itu bukan QR pesanan atau meja Siko Kopi.');
      return false;
    }
    open(code);
    return true;
  };
  const code = orderFromQr(`SK-${manual.replace(/\D/g, '').padStart(6, '0')}`);
  return (
    <Screen title="Scan pesanan atau meja">
      <Muted style={{ marginBottom: 14 }}>Minta pelanggan membuka halaman pesanannya, lalu scan QR di sebelah nomor antrean. Scan QR meja untuk mengosongkan mejanya.</Muted>
      <QrScanner onScan={onScan} />
      <Notice text={error} />
      <Section title="Cari dengan kode">
        <Field label="Nomor pesanan" value={manual} onChangeText={setManual} placeholder="SK-000123" keyboardType="number-pad" maxLength={14} />
        <Btn title="Buka pesanan" style={{ marginTop: 14 }} disabled={!manual.replace(/\D/g, '') || !code} onPress={() => code && open(code)} />
      </Section>
    </Screen>
  );
}
