import { Product } from '@/data/products';
import type { OrderItem } from '@/lib/orders-api';
import { supabase } from '@/lib/supabase';

export type OptionGroup = 'suhu' | 'ukuran' | 'gula' | 'susu' | 'tambahan';

export interface MenuOption {
  key: string;
  group_key: OptionGroup;
  group_label: string;
  label: string;
  price: number;
  is_default: boolean;
}

export interface Racikan {
  options: string[];
  note: string;
}

export const NOTE_MAX = 100;

// Pilihan dan harganya diatur di tabel menu_options. Kosong = tabel belum ada, jadi menu dipesan apa adanya.
export async function getMenuOptions(): Promise<MenuOption[]> {
  const { data, error } = await supabase
    .from('menu_options')
    .select('key, group_key, group_label, label, price, is_default')
    .eq('is_active', true)
    .order('sort');
  return error || !data ? [] : (data as MenuOption[]);
}

// shortcut: jenis menu ditebak dari nama/deskripsi; tambah kolom kategori di products kalau menunya makin beragam.
const isFood = (p: Product) =>
  p.category === 'makanan' || p.category === 'merch' || p.emoji === '🥐' || /croissant|roti|pastry|kue|cake|donat/i.test(p.name);
const icedOnly = (p: Product) => /^(es|iced|cold)\b/i.test(p.name);
const hotOnly = (p: Product) => /tubruk/i.test(p.name);
const nonCoffee = (p: Product) => /matcha|chocolate|cokelat|\bteh\b|\btea\b/i.test(p.name);
export const usesMilk = (p: Product) => /susu|latte|cappuccino|macchiato|chocolate|cokelat|teh tarik/i.test(`${p.name} ${p.description}`);

export function optionsFor(product: Product, all: MenuOption[]): MenuOption[] {
  if (isFood(product)) return [];
  return all.filter((o) => {
    if (o.key === 'suhu:panas') return !icedOnly(product);
    if (o.group_key === 'suhu') return !hotOnly(product);
    if (o.group_key === 'susu') return usesMilk(product);
    if (o.key === 'tambahan:extra_shot') return !nonCoffee(product);
    return true;
  });
}

export interface TastePrefs {
  sugar: string | null;
  milk: string | null;
  allergy: string;
}

// prefs = selera yang disimpan pelanggan di Pengaturan.
export function defaultRacikan(product: Product, all: MenuOption[], prefs?: TastePrefs): Racikan {
  const available = optionsFor(product, all);
  const cold = icedOnly(product) || /dingin/i.test(product.description);
  const options: string[] = [];
  for (const group of ['suhu', 'ukuran', 'gula', 'susu'] as const) {
    const choices = available.filter((o) => o.group_key === group);
    const mine = group === 'gula' ? prefs?.sugar : group === 'susu' ? prefs?.milk : null;
    const preferred =
      choices.find((o) => o.key === mine) ?? choices.find((o) => o.is_default || (cold && o.key === 'suhu:dingin')) ?? choices[0];
    if (preferred) options.push(preferred.key);
  }
  return { options, note: prefs?.allergy.trim() ? `Alergi: ${prefs.allergy.trim()}`.slice(0, NOTE_MAX) : '' };
}

// Kata berbeda untuk alergen yang sama, Indonesia dan Inggris. Lebih baik memperingatkan berlebihan daripada terlewat.
const ALLERGEN_WORDS = [
  ['susu', 'laktosa', 'keju', 'krim', 'milk', 'dairy', 'lactose', 'cheese', 'cream'],
  ['kacang', 'almond', 'mete', 'hazelnut', 'nut'],
  ['kedelai', 'soy'],
  ['telur', 'telor', 'egg'],
  ['gluten', 'gandum', 'terigu', 'wheat', 'flour'],
  ['ikan', 'fish'],
  ['udang', 'kepiting', 'kerang', 'seafood', 'shrimp', 'prawn', 'crab', 'shellfish'],
];
const sameAllergen = (word: string) => [word, ...ALLERGEN_WORDS.filter((group) => group.some((g) => word.includes(g))).flat()];

// Kata alergi pelanggan yang tercantum di info alergen menu.
export const allergyMatches = (product: Product, allergy: string): string[] =>
  allergy
    .toLowerCase()
    .split(/[,;/]|\bdan\b|\band\b/)
    .map((w) => w.trim())
    .filter((w) => w.length > 2 && sameAllergen(w).some((x) => (product.allergens ?? '').toLowerCase().includes(x)));

// Tambahan bisa lebih dari satu; grup lain tepat satu pilihan.
export function toggleOption(current: string[], option: MenuOption): string[] {
  if (option.group_key === 'tambahan') {
    return current.includes(option.key) ? current.filter((k) => k !== option.key) : [...current, option.key];
  }
  return [...current.filter((k) => !k.startsWith(`${option.group_key}:`)), option.key];
}

export const optionsPrice = (options: string[], all: MenuOption[]): number =>
  all.reduce((sum, o) => (options.includes(o.key) ? sum + o.price : sum), 0);

export const hasMissingOption = (options: string[], all: MenuOption[]): boolean =>
  options.some((key) => !all.some((o) => o.key === key));

export function describeRacikan({ options, note }: Racikan, all: MenuOption[]): string {
  const labels = all
    .filter((o) => options.includes(o.key) && !o.is_default)
    .map((o) => (o.group_key === 'gula' ? `Gula ${o.label}` : o.group_key === 'susu' ? `Susu ${o.label}` : o.label));
  return [...labels, ...(note.trim() ? [`"${note.trim()}"`] : [])].join(' · ');
}

// Racikan yang sama digabung jadi satu baris keranjang; yang beda jadi baris sendiri.
export const lineKey = (productId: number, { options, note }: Racikan): string =>
  `${productId}|${[...options].sort().join(',')}|${note.trim()}`;

// null = menu atau salah satu pilihannya sedang tidak ada. Tidak diganti diam-diam: susu oat bisa karena alergi.
export function racikanFromOrder(item: OrderItem, products: Product[], all: MenuOption[]): { product: Product; racikan: Racikan } | null {
  const product = products.find((p) => p.id === item.product_id && p.name === item.product_name);
  const options = item.options ?? [];
  if (!product || hasMissingOption(options, all)) return null;
  // Pesanan sebelum ada racikan tidak menyimpan pilihan: pakai standar.
  if (options.length === 0) return { product, racikan: defaultRacikan(product, all) };
  return { product, racikan: { options, note: item.customization?.Catatan ?? '' } };
}
