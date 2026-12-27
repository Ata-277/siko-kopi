import { Category, Product, products as localProducts } from '@/data/products';
import { ApiCoffee, CoffeeType } from '@/types/coffee';
import { applyPromos, getTodayPromos } from '@/lib/promo';
import { supabase } from '@/lib/supabase';
import { delay } from '@/utils/delay';

const BASE_URL = 'https://api.sampleapis.com/coffee';

const priceFor = (id: number): number => 16000 + (id % 7) * 1000;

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

function fetchCoffeeList(type: CoffeeType): Promise<ApiCoffee[]> {
  return new Promise((resolve, reject) => {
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

interface ProductRow {
  id: number;
  name: string;
  description: string | null;
  price: number;
  image: string | null;
  emoji: string | null;
  category?: Category;
  is_available?: boolean;
  stock_left?: number | null;
  is_hidden?: boolean;
  kcal?: number | null;
  tasting?: string | null;
  allergens?: string | null;
  created_by?: string | null;
  created_at?: string;
}

const NEW_DAYS = 14;

// Baris Supabase tanpa gambar memakai foto menu lokal dengan nama yang sama.
const localImageFor = (name: string): string =>
  localProducts.find((p) => p.name.toLowerCase() === name.trim().toLowerCase())?.image ?? '';

// live = dari database kafe. Menu cadangan hanya untuk dilihat: id-nya beda, jadi tidak boleh dipesan.
// promosRead = false: promo tidak terbaca, jadi harga yang tampil harga normal.
export async function getProducts(): Promise<{ products: Product[]; live: boolean; promosRead: boolean }> {
  await delay(300);

  const [{ data, error }, promos] = await Promise.all([
    // Lewati data uji performa ("... Varian 13" dst); filter yang sama ada di fungsi todays_promos.
    supabase.from('products').select('*').not('name', 'match', ' Varian [0-9]+$').order('id'),
    getTodayPromos(),
  ]);
  if (!error && data && data.length > 0) {
    const rows = (data as ProductRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      price: row.price,
      image: row.image || localImageFor(row.name),
      emoji: row.emoji ?? undefined,
      category: row.category,
      available: (row.is_available ?? true) && row.stock_left !== 0,
      switchedOff: row.is_available === false,
      stockLeft: row.stock_left ?? undefined,
      hidden: row.is_hidden ?? false,
      // Hanya menu yang ditambah admin lewat aplikasi; menu bawaan tidak dianggap baru.
      isNew: !!row.created_by && !!row.created_at && Date.now() - new Date(row.created_at).getTime() < NEW_DAYS * 86_400_000,
      kcal: row.kcal ?? undefined,
      tasting: row.tasting ?? undefined,
      allergens: row.allergens ?? undefined,
    }));
    return { products: applyPromos(rows, promos), live: true, promosRead: promos !== null };
  }

  try {
    const [hot, iced] = await Promise.all([fetchCoffeeList('hot'), fetchCoffeeList('iced')]);
    return { products: [...hot.map((c) => toProduct(c, 'hot')), ...iced.map((c) => toProduct(c, 'iced'))], live: false, promosRead: false };
  } catch {
    return { products: localProducts, live: false, promosRead: false };
  }
}

export { localProducts };
