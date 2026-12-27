import type { Product } from '@/data/products';

// Pemeriksaan nama kembar. "same" ditolak (database juga menolaknya, migrasi nama_menu); "similar" cuma diingatkan.
export type NameClash = { kind: 'same' | 'similar'; product: Product };

// Sama artinya untuk nama menu, jadi "Iced Coffee Milk" mirip "Es Kopi Susu".
const SAME_WORD: Record<string, string> = {
  iced: 'es', ice: 'es', dingin: 'es', cold: 'es', hot: 'panas', coffee: 'kopi', milk: 'susu', tea: 'teh',
  chocolate: 'cokelat', coklat: 'cokelat', choco: 'cokelat', capuccino: 'cappuccino', cappucino: 'cappuccino', capucino: 'cappuccino',
};
const words = (name: string) => name.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const sorted = (list: string[]) => [...list].sort().join(' ');

// Banyaknya huruf yang beda antara dua kata (Levenshtein).
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// Salah ketik: jumlah katanya sama, dan tiap kata beda paling banyak 1 huruf. Kata di bawah 4 huruf dan angka harus persis.
function typo(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((w, i) => w === b[i] || (Math.min(w.length, b[i].length) >= 4 && !/\d/.test(w + b[i]) && distance(w, b[i]) <= 1));
}

export function findNameClash(name: string, id: number | null, products: Product[]): NameClash | null {
  const mine = words(name);
  if (mine.join('').length < 2) return null;
  const others = products.filter((p) => p.id !== id).map((product) => ({ product, w: words(product.name) }));
  const same = others.find(({ w }) => sorted(w) === sorted(mine) || w.join('') === mine.join(''));
  if (same) return { kind: 'same', product: same.product };
  const plain = (list: string[]) => list.map((w) => SAME_WORD[w] ?? w).sort();
  const close = others.find(({ w }) => typo(plain(w), plain(mine)));
  return close ? { kind: 'similar', product: close.product } : null;
}
