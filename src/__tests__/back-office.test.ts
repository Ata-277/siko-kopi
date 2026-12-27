import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { elapsed, gapText, litParts, monthGrid, promoSentence, promoState, ratingAverage, ratingCounts, shiftGap, typeTime } from '@/lib/back-office';

// Sabtu, 26 Des 2026 jam 19.00 WIB
const now = Date.parse('2026-12-26T12:00:00Z');
const promo = { kind: 'percent' as const, value: 10, max_discount: 10000, min_total: 30000, max_uses: 50, expires_at: '2027-01-02T12:00:00Z' };

describe('shift kasir', () => {
  it('selisih kas dan lamanya', () => {
    expect(shiftGap({ closed_at: null, closing_cash: null, expected_cash: null })).toBeNull();
    expect(gapText(shiftGap({ closed_at: 'x', closing_cash: 215000, expected_cash: 220000 }) ?? 0)).toBe('Kurang Rp5.000');
    expect([gapText(0), gapText(2000)]).toEqual(['Kas pas', 'Lebih Rp2.000']);
    expect([elapsed(20_000), elapsed(60 * 60_000), elapsed(312 * 60_000)]).toEqual(['0 menit', '1 jam', '5 jam 12 menit']);
  });
});

describe('kode promo', () => {
  it('kedaluwarsa menang atas sakelarnya', () => {
    expect(promoState({ is_active: true, expires_at: '2026-12-25T00:00:00Z' }, now)).toBe('expired');
    expect(promoState({ is_active: false, expires_at: null }, now)).toBe('off');
    expect(promoState({ is_active: true, expires_at: promo.expires_at }, now)).toBe('on');
  });
  it('syaratnya terbaca sebagai kalimat', () => {
    expect(promoSentence(promo, now)).toBe('Potongan 10%, paling banyak Rp10.000, untuk belanja minimal Rp30.000. Sekali per akun, habis setelah dipakai 50 kali. Berlaku sampai Sabtu, 2 Jan jam 19.00.');
    expect(promoSentence({ ...promo, max_discount: null, min_total: 0, max_uses: null, expires_at: null }, now)).toBe('Potongan 10% tanpa batas rupiah untuk belanja berapa pun. Sekali per akun. Berlaku sampai kamu matikan.');
    expect(promoSentence({ ...promo, kind: 'amount', value: 5000, min_total: 0, max_uses: null, expires_at: '2026-12-27T12:00:00Z' }, now)).toBe('Potongan Rp5.000 untuk belanja berapa pun. Sekali per akun. Berlaku sampai besok jam 19.00.');
  });
});

describe('jam buka', () => {
  it('jam diketik angkanya saja', () => {
    expect(['8', '08', '083', '0830', '830', '08:30', '21.', ''].map(typeTime)).toEqual(['08', '08', '08:3', '08:30', '08:30', '08:30', '21', '']);
  });
  it('lampu menyala dari buka sampai tutup, sumbunya mulai jam 4 pagi', () => {
    expect(litParts({ open: '10:00', close: '22:00' })).toEqual([[0.25, 0.75]]);
    expect(litParts({ open: '16:00', close: '01:00' })).toEqual([[0.5, 0.875]]);
    expect(litParts({ open: '22:00', close: '10:00' })).toEqual([[0, 0.25], [0.75, 1]]);
    expect(litParts({ open: '16:00', close: '04:00' })).toEqual([[0.5, 1]]);
    expect(litParts({ open: '00:00', close: '00:00' })).toEqual([[0, 1]]);
    expect([litParts(null), litParts({ open: '08:0', close: '22:00' })]).toEqual([[], []]);
  });
});

describe('kalender dan ulasan', () => {
  it('satu bulan mulai Minggu', () => {
    const dec = monthGrid(2026, 11);
    expect(dec.slice(0, 3)).toEqual([null, null, 1]);
    expect(dec[dec.length - 1]).toBe(31);
    expect(monthGrid(2028, 1).filter(Boolean)).toHaveLength(29);
  });
  it('jumlah per bintang dan rata-rata', () => {
    const list = [{ rating: 5 }, { rating: 4 }, { rating: 4 }, { rating: 1 }];
    expect(ratingCounts(list)).toEqual([1, 0, 0, 2, 1]);
    expect(ratingAverage(list)).toBe('3,5');
  });
});
