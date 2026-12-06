// Interface: bentuk data sebuah produk
export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  image: string;
  emoji?: string; // cadangan kalau foto gagal dimuat
}

const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=800&q=80`;

// Array of objects: daftar menu lokal, dipakai kalau API tidak bisa dihubungi
export const products: Product[] = [
  { id: 1, name: 'Es Kopi Susu', description: 'Espresso, susu segar, dan gula aren.', price: 18000, emoji: '🧋', image: img('1461023058943-07fcbe16d735') },
  { id: 2, name: 'Iced Latte', description: 'Espresso dengan susu dingin, rasanya lembut.', price: 22000, emoji: '🥤', image: img('1509042239860-f550ce710b93') },
  { id: 3, name: 'Matcha Latte', description: 'Matcha dengan susu dingin.', price: 23000, emoji: '🍵', image: img('1515823064-d6e0c04616a7') },
  { id: 4, name: 'Chocolate', description: 'Cokelat pekat dengan susu.', price: 20000, emoji: '🍫', image: img('1542990253-0d0f5be5f0ed') },
  { id: 5, name: 'Americano', description: 'Espresso ditambah air panas, pahitnya pas.', price: 17000, emoji: '☕', image: img('1495474472287-4d71bcdd2085') },
  { id: 6, name: 'Cappuccino', description: 'Espresso, susu, dan busa yang tebal.', price: 21000, emoji: '☕', image: img('1572442388796-11668a67e53d') },
  { id: 7, name: 'Caramel Macchiato', description: 'Susu vanila, espresso, dan saus karamel.', price: 25000, emoji: '🍮', image: img('1485808191679-5f86510681a2') },
  { id: 8, name: 'Kopi Tubruk', description: 'Kopi hitam tumbuk kasar, diseduh langsung.', price: 12000, emoji: '☕', image: img('1514432324607-a09d9b4aefdd') },
  { id: 9, name: 'Es Kopi Aren', description: 'Kopi susu dingin dengan gula aren lebih banyak.', price: 19000, emoji: '🧋', image: img('1517701604599-bb29b565090c') },
  { id: 10, name: 'Vanilla Latte', description: 'Latte dengan sirup vanila.', price: 23000, emoji: '🥛', image: img('1541167760496-1628856ab772') },
  { id: 11, name: 'Cold Brew', description: 'Kopi diseduh dingin semalaman, segar.', price: 24000, emoji: '🧊', image: img('1559056199-641a0ac8b55e') },
  { id: 12, name: 'Teh Tarik', description: 'Teh susu manis yang ditarik sampai berbusa.', price: 15000, emoji: '🫖', image: img('1556679343-c7306c1976bc') },
];

// Fungsi: ubah angka jadi format rupiah
export const formatRupiah = (value: number): string => {
  return 'Rp' + value.toLocaleString('id-ID');
};
