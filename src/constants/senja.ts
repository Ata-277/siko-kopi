import type { DayPhase } from '@/lib/day-phase';

const LIGHT = {
  // Teks, garis tepi, ikon.
  ink: '#1E1024',
  inkSoft: '#3F2A46',
  // Judul bagian.
  title: '#1E1024',
  // Bayangan kotak.
  shade: '#1E1024',
  bg: '#FFD6A5',
  grid: 'rgba(30, 16, 36, 0.09)',
  // Kartu dan isian.
  cream: '#FFF1DC',
  field: '#FFFFFF',
  faint: 'rgba(30, 16, 36, 0.3)',
  danger: '#8A1C1C',
  bar: '#FFD23F',

  orange: '#FF7A3D',
  // Dinding dalam kios promo, dan gagang pintunya.
  shelf: '#FFF1DC',
  handle: '#FFD23F',
  yellow: '#FFD23F',
  pink: '#FF6B9A',
  lilac: '#B69CFF',
  peach: '#FFB37A',
};
export type Palette = typeof LIGHT;
export type Accent = 'orange' | 'yellow' | 'pink' | 'lilac' | 'peach' | 'cream';
export type ThemeMode = 'light' | 'dark';

// Mode gelap = malam yang ramai: langit nila, judul kuning, dan benda berwarna tetap menyala.
// Aksen di sini versi pekatnya, untuk bidang yang teksnya terang (kontras minimal 4,5:1). Tombol dan kartu
// yang menyala memakai lit() atau Fixed, dengan teks gelap di atasnya.
const DARK: Palette = {
  ink: '#FFF1DC',
  inkSoft: '#D9D2F7',
  title: '#FFD23F',
  shade: '#FFF1DC',
  bg: '#17113F',
  grid: 'rgba(255, 241, 220, 0.05)',
  cream: '#2A2069',
  field: '#1C1550',
  faint: 'rgba(255, 241, 220, 0.35)',
  danger: '#FFB4B4',
  bar: '#4636C4',

  orange: '#A43910',
  shelf: '#4636C4',
  handle: '#FF6B9A',
  yellow: '#7A5600',
  pink: '#A3265A',
  lilac: '#5F42B8',
  peach: '#85452A',
};
export const PALETTES: Record<ThemeMode, Palette> = { light: LIGHT, dark: DARK };

// Tidak ikut tema: gambar langit, struk kertas, dan stiker QR selalu seperti ini.
export const Fixed = { ...LIGHT, purple: '#2B1638' };

// Warna langit per waktu, di halaman sambutan dan Beranda.
// Mode gelap meredupkannya, supaya layar penuh warna terang tidak menyilaukan.
export const SKY: Record<ThemeMode, Record<DayPhase, string>> = {
  light: { pagi: LIGHT.peach, siang: '#9ADCFF', sore: LIGHT.pink, malam: '#150B1F' },
  dark: { pagi: '#7A2E8A', siang: '#1463A5', sore: '#B3246B', malam: '#241A78' },
};
// Rolling door kios promo, senada dengan langitnya. Di mode gelap pintunya yang jadi bagian paling cerah.
export const DOOR: Record<ThemeMode, Record<DayPhase, string>> = {
  light: { pagi: LIGHT.lilac, siang: '#4FB3E8', sore: LIGHT.pink, malam: '#2B1638' },
  dark: { pagi: LIGHT.peach, siang: '#4FB3E8', sore: LIGHT.pink, malam: '#3DD6AE' },
};
// Tahap pesanan di bar. Tombolnya berwarna tahap yang dituju, jadi gelasnya terlihat akan pindah ke mana.
export const STAGE = { new: LIGHT.pink, queue: LIGHT.yellow, making: LIGHT.orange, ready: DOOR.dark.malam, delivery: DOOR.dark.siang, scheduled: LIGHT.peach, done: LIGHT.lilac };
export const isDarkSky = (mode: ThemeMode, phase: DayPhase) => mode === 'dark' || phase === 'malam';

// Warna aksen versi menyala dan warna tulisan di atasnya; warna lain dikembalikan apa adanya.
const LIT = new Map((['orange', 'yellow', 'pink', 'lilac', 'peach'] as const).flatMap((k) => [[DARK[k], LIGHT[k]], [LIGHT[k], LIGHT[k]]]));
for (const color of Object.values(STAGE)) LIT.set(color, color);
export const lit = (bg: string, ink: string): { bg: string; ink: string } => {
  const bright = LIT.get(bg);
  return bright ? { bg: bright, ink: LIGHT.ink } : { bg, ink };
};

export const colorAt = (i: number, c: Palette) => [c.yellow, c.pink, c.lilac, c.peach][i % 4];

export const Metric = { border: 3, shadow: 4, radius: 12 };

export const Img = {
  back: require('../../assets/images/cs/back.png'),
  settings: require('../../assets/images/cs/bottom_btn4.png'),
  cart: require('../../assets/images/cs/cart.png'),
  coffee: require('../../assets/images/cs/coffee.png'),
  coffeeBean: require('../../assets/images/cs/coffee_bean.jpg'),
  favorite: require('../../assets/images/cs/favorite_white.png'),
  intro: require('../../assets/images/cs/intro_pic.jpg'),
  qrcode: require('../../assets/images/cs/qrcode.png'),
  search: require('../../assets/images/cs/search_icon.png'),
};
