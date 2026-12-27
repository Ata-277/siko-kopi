import { useState } from 'react';

import { cafeError } from '@/lib/cafe-api';

// Saklar yang langsung berubah saat diketuk, sebelum server menjawab. Kembali ke nilai server
// saat gagal, atau saat datanya selesai dibaca ulang (source = objek dari pembacaan terakhir).
export function useWanted<T>(value: T, source: unknown) {
  const [want, setWant] = useState<{ value: T } | null>(null);
  const [seen, setSeen] = useState(source);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (seen !== source) {
    setSeen(source);
    if (!busy) setWant(null);
  }
  // Pekerjaannya mengembalikan pesan = gagal dengan alasan yang sudah siap ditampilkan.
  const run = async (job: () => Promise<string | void>, next?: T): Promise<boolean> => {
    if (next !== undefined) setWant({ value: next });
    setBusy(true);
    setError('');
    const failed = await job().catch(cafeError);
    setBusy(false);
    // Yang bukan tulisan hanyalah balasan server, bukan alasan gagal.
    if (typeof failed !== 'string' || !failed) return true;
    setError(failed);
    setWant(null);
    return false;
  };
  return { shown: want ? want.value : value, busy, error, run };
}
