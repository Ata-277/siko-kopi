import { describe, expect, it } from '@jest/globals';

import { describeStatus } from '@/lib/cafe-status';
import { calendarPage, clockWib, dateTimeWib, dayLabel, expiryLabel, Hours, parseWib, pastDay, slotsForDay } from '@/lib/cafe-time';

const at = (s: string) => new Date(s).getTime();
// Minggu 08-22, Senin 18-02 (lewat tengah malam), sisanya libur.
const HOURS: Hours = [{ open: '08:00', close: '22:00' }, { open: '18:00', close: '02:00' }, null, null, null, null, null];
const SUNDAY = at('2026-12-27T13:10:00+07:00');

describe('jam kafe (WIB)', () => {
  it('format tidak tergantung zona waktu HP', () => {
    expect(clockWib('2026-12-27T17:30:00Z')).toBe('00.30');
    expect(dayLabel(at('2026-12-27T17:30:00Z'), SUNDAY)).toBe('Besok');
    expect(dateTimeWib('2026-12-31T19:00:00+07:00', SUNDAY)).toBe('Kamis, 31 Des 19.00');
  });
  it('slot hari ini mulai setelah waktu siap, berhenti sebelum tutup', () => {
    const slots = slotsForDay(HOURS, 0, SUNDAY, 30, 15).map(clockWib);
    expect(slots[0]).toBe('13.30');
    expect(slots.at(-1)).toBe('21.30');
  });
  it('buka lewat tengah malam dan hari libur', () => {
    const monday = slotsForDay(HOURS, 1, SUNDAY, 60, 15).map(clockWib);
    expect(monday[0]).toBe('18.00');
    expect(monday.at(-1)).toBe('01.00');
    expect(slotsForDay(HOURS, 2, SUNDAY, 60, 15)).toEqual([]);
  });
  it('lembar kalender mengikuti WIB dan ganti tahun', () => {
    expect(calendarPage(at('2026-12-27T17:30:00Z'))).toEqual({ date: 28, day: 'Senin', month: 'Desember', sunday: false });
    expect(calendarPage(SUNDAY).sunday).toBe(true);
    expect(calendarPage(at('2026-12-31T20:00:00+07:00'), 1)).toEqual({ date: 1, day: 'Jumat', month: 'Januari', sunday: false });
  });
  it('masa berlaku voucher', () => {
    expect(expiryLabel('2026-12-27T23:00:00+07:00', SUNDAY)).toEqual({ text: 'Habis hari ini jam 23.00', soon: true });
    expect(expiryLabel('2026-12-28T01:00:00+07:00', SUNDAY)).toEqual({ text: 'Habis besok jam 01.00', soon: true });
    expect(expiryLabel('2026-12-30T01:00:00+07:00', SUNDAY)).toEqual({ text: 'Sisa 3 hari', soon: true });
    expect(expiryLabel('2027-01-14T01:00:00+07:00', SUNDAY)).toEqual({ text: 'Sampai 14 Jan', soon: false });
  });
  it('hari untuk kabar yang sudah lewat', () => {
    expect(pastDay(SUNDAY, SUNDAY)).toBe('Hari ini');
    expect(pastDay(at('2026-12-26T23:59:00+07:00'), SUNDAY)).toBe('Kemarin');
    expect(pastDay(at('2026-12-25T08:00:00+07:00'), SUNDAY)).toBe('Jumat, 25 Des');
  });
  it('membaca tanggal tulisan admin', () => {
    expect(parseWib('2026-12-31 19:00')).toBe(at('2026-12-31T19:00:00+07:00'));
    for (const bad of ['2026-02-30 19:00', '2026-12-31 25:00', '31-12-2026 19:00', '']) expect(parseWib(bad)).toBeNull();
  });
  it('kalimat status', () => {
    const base = { is_open: true, is_paused: false, delivery_paused: false, closes_at: '2026-12-27T22:00:00+07:00', opens_at: null, active_orders: 4 };
    expect(describeStatus(base, SUNDAY)).toMatchObject({ open: true, title: 'Buka sampai 22.00', crowd: 'Sedang' });
    expect(describeStatus(base, at('2026-12-27T21:40:00+07:00')).title).toBe('Tutup 20 menit lagi');
    expect(describeStatus({ ...base, is_open: false, closes_at: null, opens_at: '2026-12-28T18:00:00+07:00' }, SUNDAY).detail).toContain('besok jam 18.00');
    expect(describeStatus({ ...base, is_open: false, is_paused: true }, SUNDAY).title).toBe('Tutup sementara');
  });
});
