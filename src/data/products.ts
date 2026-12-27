export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  // Harga sebelum diskon; hanya terisi kalau menu ini sedang promo hari ini.
  originalPrice?: number;
  image: string;
  emoji?: string;
  category?: Category;
  // false = stok habis: tetap tampil, tapi tidak bisa dipesan.
  available?: boolean;
  // Kuota hari ini. Tidak ada = tidak dibatasi.
  stockLeft?: number;
  // Dimatikan admin lewat saklar, terlepas dari kuotanya.
  switchedOff?: boolean;
  hidden?: boolean;
  isNew?: boolean;
  kcal?: number;
  tasting?: string;
  allergens?: string;
}

export type Category = 'kopi' | 'non_kopi' | 'teh' | 'makanan' | 'paket' | 'merch';
export const CATEGORY_LABEL: Record<Category, string> = {
  kopi: 'Kopi', non_kopi: 'Non-kopi', teh: 'Teh & matcha', makanan: 'Makanan', paket: 'Paket hemat', merch: 'Biji & merch',
};
export const isIced = (p: Product) => /\b(es|iced|cold)\b/i.test(p.name);

// Foto gratis dari Unsplash (Unsplash License).
const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=800&q=80`;

export const products: Product[] = [
  { id: 1, name: 'Es Kopi Susu', description: 'Espresso, susu segar, dan gula aren.', price: 18000, emoji: '🧋', image: img('1461023058943-07fcbe16d735') },
  { id: 2, name: 'Iced Latte', description: 'Espresso dengan susu dingin, rasanya lembut.', price: 22000, emoji: '🥤', image: img('1767471716700-2b3aa77b1ab6') },
  { id: 3, name: 'Matcha Latte', description: 'Matcha dengan susu dingin.', price: 23000, emoji: '🍵', image: img('1515823064-d6e0c04616a7') },
  { id: 4, name: 'Chocolate', description: 'Cokelat pekat dengan susu.', price: 20000, emoji: '🍫', image: img('1542990253-0d0f5be5f0ed') },
  { id: 5, name: 'Americano', description: 'Espresso ditambah air panas, pahitnya pas.', price: 17000, emoji: '☕', image: img('1753572736806-1f000e8f9a42') },
  { id: 6, name: 'Cappuccino', description: 'Espresso, susu, dan busa yang tebal.', price: 21000, emoji: '☕', image: img('1572442388796-11668a67e53d') },
  { id: 7, name: 'Caramel Macchiato', description: 'Susu vanila, espresso, dan saus karamel.', price: 25000, emoji: '🍮', image: img('1676506739319-70bff65bfc48') },
  { id: 8, name: 'Kopi Tubruk', description: 'Kopi hitam tumbuk kasar, diseduh langsung.', price: 12000, emoji: '☕', image: img('1514432324607-a09d9b4aefdd') },
  { id: 9, name: 'Es Kopi Aren', description: 'Kopi susu dingin dengan gula aren lebih banyak.', price: 19000, emoji: '🧋', image: img('1517701604599-bb29b565090c') },
  { id: 10, name: 'Vanilla Latte', description: 'Latte dengan sirup vanila.', price: 23000, emoji: '🥛', image: img('1541167760496-1628856ab772') },
  { id: 11, name: 'Cold Brew', description: 'Kopi diseduh dingin semalaman, segar.', price: 24000, emoji: '🧊', image: img('1611938910238-819a7fa37b6c') },
  { id: 12, name: 'Teh Tarik', description: 'Teh susu manis yang ditarik sampai berbusa.', price: 15000, emoji: '🫖', image: img('1595394269751-bcf08ce7bd5d') },
];

export const formatRupiah = (value: number): string => {
  return 'Rp' + value.toLocaleString('id-ID');
};
