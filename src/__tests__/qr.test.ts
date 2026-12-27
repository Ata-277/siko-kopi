import { describe, expect, it } from '@jest/globals';

import { menuFromQr, menuQr, orderFromQr, qrMatrix, qrRuns, tableFromQr } from '@/lib/qr';

describe('QR', () => {
  it('ukuran dan pola penanda sudut benar', () => {
    const m = qrMatrix('SK-000123');
    expect(m).toHaveLength(21);
    expect(m[0].slice(0, 8)).toEqual([true, true, true, true, true, true, true, false]);
    expect(m[20].slice(0, 7)).toEqual(Array(7).fill(true));
    expect(() => qrMatrix('terlalu-panjang-sekali')).toThrow();
  });
  it('kotak yang digabung tetap menggambar kode yang sama', () => {
    for (const row of qrMatrix('MEJA-07')) expect(qrRuns(row).flatMap((r) => Array(r.length).fill(r.on))).toEqual(row);
  });
  it('hanya mengenali QR milik kafe', () => {
    expect(tableFromQr('MEJA-07')).toBe('07');
    expect(tableFromQr('https://jahat.example/MEJA-07')).toBeNull();
    expect(orderFromQr(' SK-000123 ')).toBe('SK-000123');
    expect(orderFromQr('MEJA-07')).toBeNull();
  });
  it('QR menu kembali ke nomor yang sama, dan muat di kodenya', () => {
    for (const id of [1, 12, 999999999]) {
      expect(menuFromQr(menuQr(id))).toBe(id);
      expect(qrMatrix(menuQr(id))).toHaveLength(21);
    }
    expect(menuFromQr(menuQr(null))).toBe('semua');
    for (const bad of ['MENU-', 'MENU-0', 'MENU-1a', 'MENU-12/../admin', 'https://jahat.example/MENU-1', 'MEJA-07']) expect(menuFromQr(bad)).toBeNull();
    expect(tableFromQr('MENU-12')).toBeNull();
  });
});
