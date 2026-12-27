import { describe, expect, it } from '@jest/globals';

import { chooseScene, PLAN_AT, readMessage, sceneUrl, TABLE_IDS, tableCode, tableError, tableId, tableName, TABLES } from '@/lib/cafe-map';
import { translate } from '@/lib/i18n';
import { orderErrorMessage } from '@/lib/order-workflow';
import { tableFromQr } from '@/lib/qr';

const ok = { url: 'https://x', online: true, flat: false, failed: false, slow: false };

describe('kafe 3D atau gambar', () => {
  it('3D hanya kalau semuanya mendukung', () => {
    expect(chooseScene(ok)).toEqual({ flat: false, reason: null });
    expect(chooseScene({ ...ok, online: false }).reason).toBe('offline');
    expect(chooseScene({ ...ok, failed: true }).reason).toBe('failed');
    expect(chooseScene({ ...ok, url: '' }).flat).toBe(true);
  });
  it('dipilih sendiri = tanpa alasan, HP berat menang atas yang lain', () => {
    expect(chooseScene({ ...ok, flat: true, online: false })).toEqual({ flat: true, reason: null });
    expect(chooseScene({ ...ok, slow: true, online: false }).reason).toBe('slow');
  });
  it('waktu dan gerak ikut di alamatnya', () => {
    expect(sceneUrl('https://x', 'sore', true)).toBe('https://x/?app=1&waktu=sore&gerak=0');
  });
});

describe('pesan dari halaman 3D', () => {
  it('yang dikenal dibaca, yang lain dibuang', () => {
    expect(readMessage('{"type":"meja","id":"MEJA-M01"}')).toEqual({ type: 'meja', id: 'MEJA-M01' });
    expect(readMessage('{"type":"meja","id":null}')).toEqual({ type: 'meja', id: null });
    expect(readMessage('{"type":"muat","v":7}')).toEqual({ type: 'muat', v: 1 });
    for (const bad of ['', 'null', '[]', '{"type":"meja","id":"MEJA-X"}', '{"type":"meja","id":"toString"}', '{"type":"hapus"}', '{"type":"muat","v":"1"}']) expect(readMessage(bad)).toBeNull();
  });
});

describe('meja', () => {
  it('semua meja punya letak di gambar, dan kodenya terbaca pemindai aplikasi', () => {
    for (const id of TABLE_IDS) {
      const [x, y] = PLAN_AT[id];
      expect(x > 2 && x < 98 && y > 2 && y < 98).toBe(true);
      const text = id === 'RUANG-MEETING' ? `${TABLES[id].place} Muat ${TABLES[id].seats} orang.` : TABLES[id].place;
      expect(translate(text, 'en')).not.toBe(text);
      if (id !== 'RUANG-MEETING') expect(tableFromQr(id)).toBe(TABLES[id].label.replace('-', ''));
    }
  });
  it('kode di database, di QR, dan di denah menunjuk meja yang sama', () => {
    for (const id of TABLE_IDS) expect(tableId(tableCode(id))).toBe(id);
    expect(tableCode('MEJA-OUT01')).toBe('OUT01');
    expect([tableName('OUT01'), tableName('MEETING'), tableName('07')]).toEqual(['Meja OUT-01', 'Meeting room', 'Meja 07']);
  });
  it('penolakan meja terbaca jelas, juga di checkout', () => {
    expect(tableError('table_taken')).toMatch(/dipakai orang lain/);
    expect(orderErrorMessage(new Error('table_taken'))).toBe(tableError('table_taken'));
    expect(tableError('cafe_closed')).toBeNull();
  });
});
