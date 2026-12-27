import React, { useState } from 'react';
import { View } from 'react-native';

import Skeleton from '@/components/skeleton';
import { Btn, Notice } from '@/components/ui';

interface WaitingProps {
  ready: boolean;
  error: string;
  onRetry: () => Promise<unknown>;
  // Yang sedang dibaca, misalnya "Ulasan".
  what: string;
  heights: number[];
}

// Sebelum datanya ada: kerangka yang berdenyut. Gagal: alasannya dan tombol coba lagi.
export default function Waiting({ ready, error, onRetry, what, heights }: WaitingProps) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    await onRetry();
    setBusy(false);
  };
  if (error) {
    return (
      <View>
        <Notice text={`${what} belum terbaca. ${error}`} />
        <Btn title="Coba lagi" icon="refresh" busy={busy} onPress={retry} />
      </View>
    );
  }
  if (ready) return null;
  return (
    <View accessible accessibilityLabel={`Memuat ${what.toLowerCase()}`} accessibilityLiveRegion="polite">
      {heights.map((height, i) => <Skeleton key={i} style={{ height, marginBottom: 14 }} />)}
    </View>
  );
}
