// QR kecil (versi 1, koreksi level M, mode byte): cukup untuk kode pesanan dan nomor meja, maksimal 14 karakter.
// Ditulis sendiri supaya tidak menambah paket native baru.
const SIZE = 21;
const DATA = 16;
const ECC = 10;

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function errorCorrection(data: number[]): number[] {
  let gen = [1];
  for (let i = 0; i < ECC; i++) {
    const next = Array<number>(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rest = [...data, ...Array<number>(ECC).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    if (lead) gen.forEach((g, j) => { rest[i + j] ^= mul(g, lead); });
  }
  return rest.slice(data.length);
}

export function qrMatrix(text: string): boolean[][] {
  const bytes = [...text].map((c) => c.charCodeAt(0));
  if (bytes.length > DATA - 2 || bytes.some((b) => b > 127)) throw new Error('Teks QR terlalu panjang');

  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...errorCorrection(data)].map((b) => b.toString(2).padStart(8, '0')).join('');

  const m: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array<boolean | null>(SIZE).fill(null));
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        if (!m[r0 + r] || c0 + c < 0 || c0 + c >= SIZE) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        m[r0 + r][c0 + c] = ring !== 2 && ring <= 3;
      }
  };
  finder(0, 0);
  finder(0, SIZE - 7);
  finder(SIZE - 7, 0);
  for (let i = 8; i < SIZE - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;
  m[SIZE - 8][8] = true;

  // Info format: level M, mask 0.
  const format = '101010000010010';
  for (let i = 0; i < 15; i++) {
    const on = format[i] === '1';
    if (i < 6) m[8][i] = on;
    else if (i < 8) m[8][i + 1] = on;
    else if (i === 8) m[7][8] = on;
    else m[14 - i][8] = on;
    if (i < 7) m[SIZE - 1 - i][8] = on;
    else m[8][SIZE - 15 + i] = on;
  }

  let k = 0;
  let up = true;
  for (let col = SIZE - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < SIZE; i++) {
      const r = up ? SIZE - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (m[r][c] !== null) continue;
        m[r][c] = (stream[k++] === '1') !== ((r + c) % 2 === 0);
      }
    }
    up = !up;
  }
  return m.map((row) => row.map(Boolean));
}

// Kotak sewarna yang berjajar digabung jadi satu: jauh lebih sedikit yang digambar, dan tidak ada celah halus di antaranya.
export function qrRuns(row: boolean[]): { on: boolean; length: number }[] {
  const runs: { on: boolean; length: number }[] = [];
  for (const on of row) {
    const last = runs[runs.length - 1];
    if (last?.on === on) last.length++;
    else runs.push({ on, length: 1 });
  }
  return runs;
}

export const TABLE_PREFIX = 'MEJA-';
export const tableFromQr = (text: string): string | null => /^MEJA-([A-Za-z0-9]{1,8})$/.exec(text.trim())?.[1] ?? null;
// QR menu: MENU-12 = menu nomor 12 di database, MENU saja = seluruh daftar menu.
export const menuQr = (id: number | null) => (id === null ? 'MENU' : `MENU-${id}`);
export const menuFromQr = (text: string): number | 'semua' | null => {
  const found = /^MENU(?:-([1-9]\d{0,8}))?$/.exec(text.trim());
  return found && (found[1] ? Number(found[1]) : 'semua');
};
export const orderFromQr = (text: string): string | null => /^SK-\d{1,11}$/.exec(text.trim())?.[0] ?? null;
