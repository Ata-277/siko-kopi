// Nomor meja hasil scan. Disimpan di memori sampai pesanannya terkirim, supaya tidak hilang
// waktu pelanggan bolak-balik antara Menu dan Keranjang.
export interface ScannedTable { table: string; at: number }

// Lewat dari ini dianggap sudah pergi: jangan sampai pesanan berikutnya nyasar ke meja lama.
const KEEP_MS = 3 * 60 * 60 * 1000;

let scanned: ScannedTable | null = null;
export const setScannedTable = (table: string | null, at = Date.now()) => {
  scanned = table ? { table, at } : null;
};
export const scannedTable = (now = Date.now()): ScannedTable | null => (scanned && now - scanned.at < KEEP_MS ? scanned : null);
