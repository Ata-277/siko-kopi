import { Product, products as localProducts } from '@/data/products';
import { ApiCoffee, CoffeeType } from '@/types/coffee';
import { supabase } from '@/lib/supabase';
import { delay } from '@/utils/delay';

const BASE_URL = 'https://api.sampleapis.com/coffee';

// API tidak punya harga, jadi dibuat tetap (deterministik) dari id: Rp16.000 - Rp22.000
const priceFor = (id: number): number => 16000 + (id % 7) * 1000;

// Ubah data API (ApiCoffee) menjadi bentuk Product milik aplikasi.
// Id iced digeser 1000 supaya tidak bentrok dengan id hot di keranjang.
const toProduct = (coffee: ApiCoffee, type: CoffeeType): Product => {
  const id = type === 'hot' ? coffee.id : coffee.id + 1000;
  return {
    id,
    name: coffee.title,
    description: coffee.description,
    price: priceFor(id),
    image: coffee.image,
  };
};

// Pembungkus fetch dalam Promise: resolve kalau sukses, reject kalau gagal
function fetchCoffeeList(type: CoffeeType): Promise<ApiCoffee[]> {
  return new Promise((resolve, reject) => {
    // Kalau server terlalu lama, anggap gagal
    const timer = setTimeout(() => reject(new Error('Server terlalu lama merespons')), 8000);

    fetch(`${BASE_URL}/${type}`)
      .then((response) => {
        if (response.ok) {
          resolve(response.json());
        } else {
          reject(new Error(`Server error: ${response.status}`));
        }
      })
      .catch(() => reject(new Error('Tidak bisa terhubung ke server')))
      .finally(() => clearTimeout(timer));
  });
}

// Baris tabel products di Supabase
interface ProductRow {
  id: number;
  name: string;
  description: string | null;
  price: number;
  image: string | null;
  emoji: string | null;
}

// async/await: ambil menu dari tabel products di Supabase.
// Kalau gagal atau tabel kosong, coba API sampleapis, lalu menu lokal.
export async function getProducts(): Promise<Product[]> {
  await delay(300); // supaya loading terlihat

  const { data, error } = await supabase.from('products').select('*').order('id');
  if (!error && data && data.length > 0) {
    return (data as ProductRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      price: row.price,
      image: row.image ?? '', // kosong = tampil emoji
      emoji: row.emoji ?? undefined,
    }));
  }

  try {
    const [hot, iced] = await Promise.all([fetchCoffeeList('hot'), fetchCoffeeList('iced')]);
    return [
      ...hot.map((c) => toProduct(c, 'hot')),
      ...iced.map((c) => toProduct(c, 'iced')),
    ];
  } catch {
    return localProducts;
  }
}

export { localProducts };
