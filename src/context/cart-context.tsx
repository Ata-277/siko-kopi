import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { usePreferences } from '@/context/preferences-context';
import { useProducts } from '@/context/products-context';
import { Product } from '@/data/products';
import { useAccountData } from '@/hooks/use-account-data';
import { fetchMyOrders, Order, placeOrder as placeOrderRpc, PlaceOrderInput } from '@/lib/orders-api';
import { getTodayPromos, hasPriceChanged } from '@/lib/promo';
import { defaultRacikan, describeRacikan, hasMissingOption, lineKey, optionsPrice, Racikan } from '@/lib/racikan';
import { setScannedTable } from '@/lib/table-session';

interface StoredItem extends Racikan {
  key: string;
  product: Product;
  quantity: number;
}

export interface CartItem extends StoredItem {
  // Harga menu (sudah termasuk promo) + tambahan racikan.
  unitPrice: number;
  detail: string;
  // Ada pilihan yang sedang habis: harus dihapus dulu sebelum pesan.
  unavailable: boolean;
  soldOut: boolean;
}

interface CartContextType {
  items: CartItem[];
  orders: Order[];
  // failed = percobaan terakhir gagal; orders tetap berisi data terakhir.
  ordersState: 'loading' | 'ready' | 'failed';
  reloadOrders: () => Promise<void>;
  totalItems: number;
  totalPrice: number;
  // Tanpa racikan = racikan standar menu itu (tombol + cepat).
  addToCart: (product: Product, racikan?: Racikan, quantity?: number) => void;
  increaseQty: (key: string) => void;
  decreaseQty: (key: string) => void;
  // Setelah isinya dipindah ke patungan.
  clearCart: () => void;
  // Pesanan dibuat di server (RPC place_order). Keranjang hanya dikosongkan jika berhasil.
  placeOrder: (input: Omit<PlaceOrderInput, 'items'>) => Promise<Order>;
  favorites: number[];
  toggleFavorite: (id: number) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_KEY = 'siko_cart_v2';
// Versi lama dipakai bersama semua akun, jadi pemiliknya tidak diketahui: dibuang.
const OLD_KEY = 'siko_cart_v1';

interface StoredCart {
  items: StoredItem[];
  favorites: number[];
}

const isStoredCart = (value: unknown): value is StoredCart => {
  if (!value || typeof value !== 'object') return false;
  const v = value as StoredCart;
  return (
    Array.isArray(v.items) &&
    Array.isArray(v.favorites) &&
    v.items.every((i) => i && typeof i.quantity === 'number' && i.quantity > 0 && typeof i.product?.id === 'number' && typeof i.product?.price === 'number' && typeof i.key === 'string' && Array.isArray(i.options))
  );
};
const EMPTY_CART: StoredCart = { items: [], favorites: [] };
// Tamu memilih menu dulu, baru masuk untuk membayar: pilihannya ditambahkan ke keranjang akunnya.
const mergeCart = (own: StoredCart, guest: StoredCart): StoredCart => ({
  items: [...guest.items, ...own.items.filter((i) => !guest.items.some((g) => g.key === i.key))],
  favorites: [...new Set([...own.favorites, ...guest.favorites])],
});

const NO_ORDERS = { owner: null, orders: [], state: 'loading' as const };

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [{ items: stored, favorites }, changeCart] = useAccountData(CART_KEY, EMPTY_CART, isStoredCart, mergeCart);
  const setItems = (fn: (items: StoredItem[]) => StoredItem[]) => changeCart((c) => ({ ...c, items: fn(c.items) }));
  useEffect(() => {
    AsyncStorage.removeItem(OLD_KEY).catch(() => {});
  }, []);
  const { products, menuOptions, live: menuLive, reload: reloadProducts } = useProducts();
  const { sugar, milk, allergy } = usePreferences();
  // Keranjang tersimpan di HP bisa berisi harga lama: selalu pakai harga menu terbaru.
  const items = useMemo<CartItem[]>(
    () =>
      stored.map((i) => {
        const live = products.find((p) => p.id === i.product.id && p.name === i.product.name);
        const product = live ?? i.product;
        return {
          ...i,
          product,
          unitPrice: product.price + optionsPrice(i.options, menuOptions),
          detail: describeRacikan(i, menuOptions),
          unavailable: hasMissingOption(i.options, menuOptions),
          soldOut: product.available === false || i.quantity > (product.stockLeft ?? Infinity),
        };
      }),
    [stored, products, menuOptions],
  );
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Pemiliknya ikut dicatat: pesanan akun lama tidak pernah tampil di akun yang baru masuk.
  const [box, setBox] = useState<{ owner: string | null; orders: Order[]; state: CartContextType['ordersState'] }>(NO_ORDERS);
  const { orders, state: ordersState } = box.owner === userId ? box : NO_ORDERS;
  const current = useRef(userId);
  useEffect(() => {
    current.current = userId;
  }, [userId]);

  const reloadOrders = useCallback(async () => {
    if (!userId) return setBox(NO_ORDERS);
    const mine = await fetchMyOrders(userId).catch(() => null);
    // Jawaban untuk akun yang sudah keluar datang terlambat: dibuang.
    if (current.current !== userId) return;
    // Gagal: tetap tampilkan data terakhir akun ini.
    setBox((b) => ({ owner: userId, orders: mine ?? (b.owner === userId ? b.orders : []), state: mine ? 'ready' : 'failed' }));
  }, [userId]);

  useEffect(() => {
    reloadOrders();
  }, [reloadOrders]);
  // Nomor meja hasil scan milik yang barusan keluar. Tamu yang masuk tetap membawa mejanya.
  const last = useRef(userId);
  useEffect(() => {
    if (last.current && last.current !== userId) setScannedTable(null);
    last.current = userId;
  }, [userId]);

  const toggleFavorite = (id: number) => {
    changeCart((c) => ({ ...c, favorites: c.favorites.includes(id) ? c.favorites.filter((f) => f !== id) : [...c.favorites, id] }));
  };

  let totalItems = 0;
  let totalPrice = 0;
  for (const item of items) {
    totalItems += item.quantity;
    totalPrice += item.quantity * item.unitPrice;
  }

  const addToCart = (product: Product, racikan: Racikan = defaultRacikan(product, menuOptions, { sugar, milk, allergy }), quantity = 1) => {
    const key = lineKey(product.id, racikan);
    setItems((prev) =>
      prev.some((i) => i.key === key)
        ? prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + quantity } : i))
        : [...prev, { key, product, quantity, options: racikan.options, note: racikan.note.trim() }],
    );
  };

  const increaseQty = (key: string) => {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i)));
  };

  const decreaseQty = (key: string) => {
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity - 1 } : i)).filter((i) => i.quantity > 0),
    );
  };

  const placeOrder = async (input: Omit<PlaceOrderInput, 'items'>): Promise<Order> => {
    if (items.length === 0) throw new Error('invalid_items');
    if (!menuLive) {
      reloadProducts();
      throw new Error('menu_offline');
    }
    if (items.some((i) => i.unavailable)) {
      reloadProducts();
      throw new Error('option_unavailable');
    }
    const promos = await getTodayPromos();
    if (promos && hasPriceChanged(items.map((i) => i.product), promos)) {
      reloadProducts();
      throw new Error('price_changed');
    }
    const order = await placeOrderRpc({
      ...input,
      items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity, options: i.options, note: i.note })),
    });
    setItems(() => []);
    setBox((b) => (b.owner === userId ? { ...b, orders: [order, ...b.orders.filter((o) => o.id !== order.id)] } : b));
    return order;
  };

  return (
    <CartContext.Provider
      value={{ items, orders, ordersState, reloadOrders, totalItems, totalPrice, addToCart, increaseQty, decreaseQty, clearCart: () => setItems(() => []), placeOrder, favorites, toggleFavorite }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextType {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart harus dipakai di dalam CartProvider');
  }
  return context;
}