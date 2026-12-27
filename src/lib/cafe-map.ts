import type { DayPhase } from '@/lib/day-phase';
import type { TableState } from '@/lib/tables-api';

// Halaman 3D-nya di Vercel. Sumbernya di folder kafe-3d; kosong = selalu pakai gambar dari dalam aplikasi.
export const CAFE_3D_URL = 'https://siko-kafe.vercel.app';

export type CafeView = 'luar' | 1 | 2;
export type TableId = keyof typeof TABLES;
interface CafeTable { label: string; view: 1 | 2; seats: number; place: string }

// Nama mejanya sama dengan objek di model 3D dan isi QR-nya: MEJA-M01, MEJA-OUT03, dan seterusnya.
export const TABLES = {
  'MEJA-K01': { label: 'K01', view: 1, seats: 4, place: 'Meja bundar di tengah, dekat bar.' },
  'MEJA-M01': { label: 'M01', view: 1, seats: 2, place: 'Di sofa dekat jendela depan. Ada stop kontak.' },
  'MEJA-M02': { label: 'M02', view: 1, seats: 2, place: 'Di sofa, sisi kanan. Ada stop kontak.' },
  'MEJA-M03': { label: 'M03', view: 1, seats: 2, place: 'Di sofa dekat tangga. Ada stop kontak.' },
  'MEJA-OUT01': { label: 'OUT-01', view: 1, seats: 2, place: 'Di halaman depan, di balik pohon.' },
  'MEJA-OUT02': { label: 'OUT-02', view: 1, seats: 2, place: 'Di halaman depan, dekat jalan masuk.' },
  'MEJA-OUT03': { label: 'OUT-03', view: 1, seats: 2, place: 'Di lorong samping. Boleh merokok.' },
  'MEJA-OUT04': { label: 'OUT-04', view: 1, seats: 2, place: 'Di ujung lorong samping. Boleh merokok.' },
  'MEJA-M05': { label: 'M05', view: 2, seats: 1, place: 'Di tengah lantai 2, dekat pintu balkon.' },
  'MEJA-M06': { label: 'M06', view: 2, seats: 1, place: 'Di tengah lantai 2, dekat tangga.' },
  'MEJA-OUT05': { label: 'OUT-05', view: 2, seats: 2, place: 'Di balkon, sisi kiri.' },
  'MEJA-OUT06': { label: 'OUT-06', view: 2, seats: 2, place: 'Di balkon, sisi kanan.' },
  'RUANG-MEETING': { label: 'Meeting', view: 2, seats: 8, place: 'Ruang kaca dengan TV dan papan tulis.' },
} satisfies Record<string, CafeTable>;
export const TABLE_IDS = Object.keys(TABLES) as TableId[];

// Di database mejanya cukup K01 dan OUT01; meeting room = MEETING.
export const tableCode = (id: TableId): string => (id === 'RUANG-MEETING' ? 'MEETING' : id.replace('MEJA-', ''));
export const tableId = (code: string): TableId | null => TABLE_IDS.find((id) => tableCode(id) === code) ?? null;
export function tableName(code: string): string {
  const id = tableId(code);
  return id === 'RUANG-MEETING' ? 'Meeting room' : `Meja ${id ? TABLES[id].label : code}`;
}
// Di tengah kalimat: meja K01.
export const tableWord = (code: string): string => tableName(code).replace(/^M/, 'm');
// Tulisan dan warnanya sama di denah, kartu meja, dan halaman staff.
export const TABLE_STATE: Record<TableState, { text: string; color: string; scene: string }> = {
  free: { text: 'Kosong', color: '#FFF1DC', scene: 'kosong' },
  held: { text: 'Ditahan', color: '#FFC247', scene: 'ditahan' },
  reserved: { text: 'Sudah dipesan', color: '#FFC247', scene: 'ditahan' },
  used: { text: 'Dipakai', color: '#FF8A5C', scene: 'dipakai' },
  dirty: { text: 'Dibersihkan', color: '#8FD6E2', scene: 'bersih' },
};
// Penolakan dari database, dipakai scan, checkout, reservasi, dan halaman staff.
const TABLE_ERRORS: [string, string][] = [
  ['table_taken', 'Meja itu lagi dipakai orang lain. Kalau kalian semeja, pesan bareng lewat Patungan.'],
  ['table_dirty', 'Meja itu masih dibersihkan. Pilih meja lain dulu, ya.'],
  ['table_reserved', 'Meja itu sudah dipesan untuk jam ini. Pilih meja lain, ya.'],
  ['table_unknown', 'Nomor meja itu nggak ada. Cek lagi stikernya.'],
  ['table_has_order', 'Pesananmu di meja ini belum selesai. Tunggu sampai diantar, ya.'],
  ['table_booked', 'Meja itu baru saja dipesan orang lain. Pilih meja atau jam lain.'],
  ['table_too_small', 'Kursinya kurang untuk jumlah orangmu. Pilih meja lain.'],
];
export const tableError = (raw: string): string | null => TABLE_ERRORS.find(([key]) => raw.includes(key))?.[1] ?? null;

// Letak tiap meja di gambar 2D, dalam persen dari kiri dan atas. Dihitung oleh kafe-3d/gambar.py.
export const PLAN_RATIO = 3 / 4;
export const PLAN_AT: Record<TableId, [number, number]> = {
  'MEJA-K01': [39, 39.7], 'MEJA-M01': [52.6, 53.3], 'MEJA-M02': [67, 47.6], 'MEJA-M03': [52.5, 41.9],
  'MEJA-OUT01': [12, 70.6], 'MEJA-OUT02': [36.5, 70.6], 'MEJA-OUT03': [82, 46.3], 'MEJA-OUT04': [81.3, 33.9],
  'MEJA-M05': [60.9, 58.6], 'MEJA-M06': [60.8, 51.8], 'MEJA-OUT05': [20.1, 71.4], 'MEJA-OUT06': [75.9, 71.4],
  'RUANG-MEETING': [30.4, 38],
};

export type SceneMessage =
  | { type: 'siap' }
  | { type: 'muat'; v: number }
  | { type: 'meja'; id: TableId | null }
  | { type: 'gagal' }
  | { type: 'lambat' };

// Pesan dari halaman 3D dianggap teks asing: yang bentuknya tidak dikenal dibuang.
export function readMessage(data: string): SceneMessage | null {
  let m: { type?: unknown; v?: unknown; id?: unknown };
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  if (m.type === 'siap' || m.type === 'gagal' || m.type === 'lambat') return { type: m.type };
  if (m.type === 'muat' && typeof m.v === 'number') return { type: 'muat', v: Math.min(1, Math.max(0, m.v)) };
  if (m.type === 'meja' && (m.id === null || Object.hasOwn(TABLES, String(m.id)))) return { type: 'meja', id: m.id as TableId | null };
  return null;
}

interface SceneState { url: string; online: boolean; flat: boolean; failed: boolean; slow: boolean }
export type FlatReason = 'offline' | 'failed' | 'slow' | null;

// 3D hanya kalau halamannya ada, internetnya ada, dan HP-nya kuat. Selain itu gambar dari dalam aplikasi.
export function chooseScene({ url, online, flat, failed, slow }: SceneState): { flat: boolean; reason: FlatReason } {
  if (slow) return { flat: true, reason: 'slow' };
  if (flat) return { flat: true, reason: null };
  if (!online) return { flat: true, reason: 'offline' };
  if (failed || !url) return { flat: true, reason: 'failed' };
  return { flat: false, reason: null };
}

export const sceneUrl = (base: string, phase: DayPhase, reduced: boolean) => `${base}/?app=1&waktu=${phase}${reduced ? '&gerak=0' : ''}`;
