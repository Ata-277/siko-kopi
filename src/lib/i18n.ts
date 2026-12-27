import { EN } from '@/lib/en';

export type Lang = 'id' | 'en';

const DAYS: Record<string, string> = { minggu: 'Sun', senin: 'Mon', selasa: 'Tue', rabu: 'Wed', kamis: 'Thu', jumat: 'Fri', sabtu: 'Sat' };
const MONTHS: Record<string, string> = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
// "Senin, 28 Des 14.00" dan "28 Des, 14.00"
const DATE = new RegExp(`^(?:(${Object.keys(DAYS).join('|')}), )?(\\d{1,2}) (jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)\\b(.*)$`, 'i');

// Pola terpanjang dicoba dulu, supaya yang spesifik menang dari yang umum seperti "{0} orang".
const PATTERNS = Object.entries(EN)
  .filter(([id]) => id.includes('{0}'))
  .sort(([a], [b]) => b.replace(/\{\d\}/g, '').length - a.replace(/\{\d\}/g, '').length)
  .map(([id, en]) => ({
    en,
    regex: new RegExp(`^${id.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)')}$`, 's'),
  }));

const cache = new Map<string, string>();

function toEnglish(text: string): string {
  if (!/[a-z]/i.test(text)) return text;
  if (EN[text]) return EN[text];
  const known = cache.get(text);
  if (known !== undefined) return known;

  let out = text;
  const date = DATE.exec(text);
  const pattern = PATTERNS.find((p) => p.regex.test(text));
  if (/ [·→] /.test(text)) {
    out = text.split(/( [·→] )/).map((x) => (/^ [·→] $/.test(x) ? x : toEnglish(x))).join('');
  } else if (date) {
    const month = date[3].toLowerCase();
    out = `${date[1] ? `${DAYS[date[1].toLowerCase()]}, ` : ''}${date[2]} ${MONTHS[month] ?? month[0].toUpperCase() + month.slice(1)}${date[4]}`;
  } else if (pattern) {
    const parts = pattern.regex.exec(text) ?? [];
    out = pattern.en.replace(/\{(\d)\}/g, (_, i) => toEnglish(parts[Number(i) + 1]));
  } else if (text.includes(', ')) {
    // Daftar racikan: "Es sedikit, 50%, Kedelai".
    const list = text.split(', ');
    if (list.some((x) => EN[x])) out = list.map((x) => EN[x] ?? x).join(', ');
  }
  if (cache.size > 2000) cache.clear();
  cache.set(text, out);
  return out;
}

// Bahasa yang sedang dipakai, untuk teks di luar komponen (dialog bawaan HP, pesan yang dibagikan).
let current: Lang = 'id';
export const setCurrentLang = (lang: Lang) => {
  current = lang;
};

export function translate(text: string, lang: Lang = current): string {
  if (lang === 'id') return text;
  const trimmed = text.trim();
  return trimmed ? text.replace(trimmed, () => toEnglish(trimmed)) : text;
}
