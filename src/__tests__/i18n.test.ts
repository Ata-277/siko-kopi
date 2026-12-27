import { describe, expect, it } from '@jest/globals';

import { EN } from '@/lib/en';
import { translate } from '@/lib/i18n';

const en = (s: string) => translate(s, 'en');

describe('bahasa Inggris', () => {
  it('bahasa Indonesia tidak diubah', () => {
    expect(translate('Selamat pagi, Ata!', 'id')).toBe('Selamat pagi, Ata!');
  });
  it('teks tetap, teks dengan isi, dan isi yang ikut diterjemahkan', () => {
    expect(en('Pesan sekarang')).toBe('Order now');
    expect(en('Selamat malam, Ata!')).toBe('Good evening, Ata!');
    expect(en('Gratis 1 minuman, minimal belanja Rp20.000')).toBe('1 free drink, min. spend Rp20.000');
    expect(en('Diambil Senin, 28 Des 14.00')).toBe('Pickup Mon, 28 Dec 14.00');
    expect(en('24 Des, 18.26')).toBe('24 Dec, 18.26');
    expect(en('22 Des, 23.38 · Bawa pulang · Rp18.000')).toBe('22 Dec, 23.38 · Takeaway · Rp18.000');
    expect(en('Buka besok jam 08.00. Kamu bisa pesan untuk diambil nanti.')).toBe('Opens tomorrow at 08.00. You can order for later pickup.');
  });
  it('racikan, daftar, dan spasi di pinggir', () => {
    expect(en('Es sedikit · Gula 50% · Susu Kedelai · "tanpa tutup"')).toBe('Less ice · 50% sugar · Soy milk · "tanpa tutup"');
    expect(en('2x Iced Latte (Es sedikit, 50%, Oat)')).toBe('2x Iced Latte (Less ice, 50%, Oat)');
    expect(en('Masukin keranjang · ')).toBe('Add to cart · ');
  });
  it('teks dari server', () => {
    expect(en('SK-000123 dibatalkan. Alasan: stok habis')).toBe('SK-000123 was cancelled. Reason: stok habis');
    expect(en('Kado ulang tahun. Berlaku 14 hari.')).toBe('Birthday gift. Valid for 14 days.');
  });
  it('yang tidak ada di kamus dibiarkan', () => {
    expect(en('Es Kopi Susu')).toBe('Es Kopi Susu');
    expect(en('')).toBe('');
  });
  it('tiap {n} di kamus ada di kedua bahasa', () => {
    const slots = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();
    expect(Object.entries(EN).filter(([a, b]) => slots(a) !== slots(b))).toEqual([]);
  });
});
