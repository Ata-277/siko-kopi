import { describe, expect, it } from '@jest/globals';

import { DOOR, Fixed, lit, PALETTES, SKY, STAGE } from '@/constants/senja';

const channel = (hex: string, i: number) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const light = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

describe('kontras warna mode gelap', () => {
  const dark = PALETTES.dark;
  it.each([dark.bg, dark.cream, dark.field, dark.bar, dark.shelf, ...Object.values(SKY.dark)])('teks terang dan judul terbaca di %s', (ground) => {
    expect(contrast(dark.ink, ground)).toBeGreaterThanOrEqual(4.5);
    // Judul selalu besar dan tebal.
    expect(contrast(dark.title, ground)).toBeGreaterThanOrEqual(3);
  });
  it.each(['orange', 'yellow', 'pink', 'lilac', 'peach'] as const)('%s: versi pekat untuk teks terang, versi menyala untuk teks gelap', (name) => {
    expect(contrast(dark.ink, dark[name])).toBeGreaterThanOrEqual(4.5);
    // Judul jenis menu memakai warna menyala langsung di atas lembar gelap.
    expect(contrast(Fixed[name], dark.cream)).toBeGreaterThanOrEqual(4.5);
    const on = lit(dark[name], dark.ink);
    expect(on.bg).toBe(Fixed[name]);
    expect(contrast(on.ink, on.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(Object.values(DOOR.dark))('tulisan gelap terbaca di pintu kios %s', (door) => expect(contrast(Fixed.ink, door)).toBeGreaterThanOrEqual(4.5));
  it.each(Object.values(STAGE))('tombol tahap pesanan %s bertulisan gelap', (stage) => {
    expect(lit(stage, dark.ink)).toEqual({ bg: stage, ink: Fixed.ink });
    expect(contrast(Fixed.ink, stage)).toBeGreaterThanOrEqual(4.5);
  });
  it('warna yang bukan aksen tidak diubah', () => expect(lit(dark.cream, dark.ink)).toEqual({ bg: dark.cream, ink: dark.ink }));
});
