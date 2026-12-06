import React, { createContext, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { Product } from '@/data/products';
import { supabase } from '@/lib/supabase';

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderHistory {
  id: number;
  date: string;
  summary: string;
  total: number;
}

interface CartContextType {
  items: CartItem[];
  orders: OrderHistory[];
  totalItems: number;
  totalPrice: number;
  addToCart: (product: Product) => void;
  increaseQty: (id: number) => void;
  decreaseQty: (id: number) => void;
  removeItem: (id: number) => void;
  placeOrder: () => void;
  favorites: number[]; // id produk yang di-love
  toggleFavorite: (id: number) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

// Baris tabel orders di Supabase
interface OrderRow {
  id: number;
  summary: string;
  total: number;
  created_at: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

const toHistory = (row: OrderRow): OrderHistory => ({
  id: row.id,
  date: formatDate(row.created_at),
  summary: row.summary,
  total: row.total,
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderHistory[]>([]);
  const { user } = useAuth();

  // Ambil riwayat pesanan dari Supabase tiap kali user berganti (login / logout).
  // RLS di database memastikan yang terbaca cuma pesanan milik user ini.
  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    supabase
      .from('orders')
      .select('id, summary, total, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) setOrders((data as OrderRow[]).map(toHistory));
      });
  }, [user]);
  const [favorites, setFavorites] = useState<number[]>([]);

  // Tambah ke favorit kalau belum ada, hapus kalau sudah ada
  const toggleFavorite = (id: number) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]));
  };

  // Total dihitung langsung dari items (tidak disimpan di state terpisah)
  // supaya tidak ada dua sumber data yang bisa tidak sinkron.
  let totalItems = 0;
  let totalPrice = 0;
  for (const item of items) {
    totalItems += item.quantity;
    totalPrice += item.quantity * item.product.price;
  }

  const addToCart = (product: Product) => {
    setItems((prev) => {
      const exists = prev.find((i) => i.product.id === product.id);
      if (exists) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const increaseQty = (id: number) => {
    setItems((prev) =>
      prev.map((i) => (i.product.id === id ? { ...i, quantity: i.quantity + 1 } : i))
    );
  };

  // Kalau jumlah jadi 0, item otomatis dihapus
  const decreaseQty = (id: number) => {
    setItems((prev) =>
      prev
        .map((i) => (i.product.id === id ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (id: number) => {
    setItems((prev) => prev.filter((i) => i.product.id !== id));
  };

  // Konfirmasi: simpan pesanan ke tabel orders di Supabase, lalu kosongkan keranjang.
  // user_id diisi otomatis oleh database lewat auth.uid().
  const placeOrder = () => {
    if (items.length === 0) return;
    const summary = items.map((i) => `${i.quantity}x ${i.product.name}`).join(', ');
    const total = totalPrice;
    setItems([]);

    supabase
      .from('orders')
      .insert({ summary, total })
      .select('id, summary, total, created_at')
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          // Gagal simpan (misal offline): tetap tampil di riwayat sementara
          setOrders((prev) => [
            { id: Date.now(), date: formatDate(new Date().toISOString()), summary, total },
            ...prev,
          ]);
          return;
        }
        setOrders((prev) => [toHistory(data as OrderRow), ...prev]);
      });
  };

  return (
    <CartContext.Provider
      value={{ items, orders, totalItems, totalPrice, addToCart, increaseQty, decreaseQty, removeItem, placeOrder, favorites, toggleFavorite }}>
      {children}
    </CartContext.Provider>
  );
}

// Hook kecil supaya halaman cukup menulis: const { items } = useCart();
export function useCart(): CartContextType {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart harus dipakai di dalam CartProvider');
  }
  return context;
}