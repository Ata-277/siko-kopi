// Jam kafe selalu WIB (UTC+7), apa pun zona waktu HP-nya.
const WIB = 7 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

export type DayHours = { open: string; close: string } | null;
// Tujuh isi, mulai Minggu.
export type Hours = DayHours[];

export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const pad = (n: number) => String(n).padStart(2, '0');

const wib = (at: number) => new Date(at + WIB);
export const startOfDay = (at: number) => Math.floor((at + WIB) / DAY) * DAY - WIB;
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export const clockWib = (at: number | string): string => {
  const d = wib(new Date(at).getTime());
  return `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`;
};

export function dayLabel(at: number, now: number): string {
  const diff = Math.round((startOfDay(at) - startOfDay(now)) / DAY);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';
  const d = wib(at);
  return `${DAY_NAMES[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// Hari untuk sesuatu yang sudah lewat, misalnya notifikasi.
export function pastDay(at: number, now: number): string {
  return Math.round((startOfDay(now) - startOfDay(at)) / DAY) === 1 ? 'Kemarin' : dayLabel(at, now);
}

export const dateTimeWib = (at: string | number, now = Date.now()): string =>
  `${dayLabel(new Date(at).getTime(), now)} ${clockWib(at)}`;

// Lembar kalender untuk hari itu, atau sekian hari sesudahnya.
export function calendarPage(at: number, plusDays = 0) {
  const d = wib(at + plusDays * DAY);
  return { date: d.getUTCDate(), day: DAY_NAMES[d.getUTCDay()], month: MONTH_NAMES[d.getUTCMonth()], sunday: d.getUTCDay() === 0 };
}

// Tanggal WIB sebagai "2026-12-31".
export const dateKey = (at: number): string => wib(at).toISOString().slice(0, 10);

// Masa berlaku dalam bahasa sehari-hari. soon = tinggal 3 hari atau kurang.
export function expiryLabel(expires: string, now = Date.now()): { text: string; soon: boolean } {
  const at = new Date(expires).getTime();
  const days = Math.round((startOfDay(at) - startOfDay(now)) / DAY);
  const d = wib(at);
  if (days <= 0) return { text: `Habis hari ini jam ${clockWib(at)}`, soon: true };
  if (days === 1) return { text: `Habis besok jam ${clockWib(at)}`, soon: true };
  return days <= 3 ? { text: `Sisa ${days} hari`, soon: true } : { text: `Sampai ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`, soon: false };
}

// Pilihan jam dalam satu hari buka. Kafe yang tutup lewat tengah malam tetap dihitung di hari bukanya.
export function slotsForDay(hours: Hours, dayOffset: number, now: number, stepMin: number, leadMin: number): number[] {
  const day = startOfDay(now) + dayOffset * DAY;
  const h = hours[wib(day).getUTCDay()];
  if (!h) return [];
  const open = day + minutesOf(h.open) * 60_000;
  let close = day + minutesOf(h.close) * 60_000;
  if (close <= open) close += DAY;
  const slots: number[] = [];
  for (let t = open; t < close; t += stepMin * 60_000) {
    if (t >= now + leadMin * 60_000) slots.push(t);
  }
  return slots;
}

// "2026-12-31 19:00" (WIB) -> waktu; null kalau salah tulis.
export function parseWib(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(text.trim());
  if (!m || !isTime(`${m[4]}:${m[5]}`)) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = Date.UTC(y, mo - 1, d, Number(m[4]), Number(m[5]));
  const check = new Date(utc);
  return check.getUTCMonth() === mo - 1 && check.getUTCDate() === d ? utc - WIB : null;
}
