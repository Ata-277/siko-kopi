import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { useConfig } from '@/context/config-context';
import { Product } from '@/data/products';
import { fetchPopularIds, fetchRatings, Rating } from '@/lib/cafe-api';
import { startOfDay } from '@/lib/cafe-time';
import { getMenuOptions, MenuOption } from '@/lib/racikan';
import { getProducts, localProducts } from '@/services/productService';

interface ProductsContextType {
  // Tanpa menu yang disembunyikan admin.
  products: Product[];
  // Semua menu, untuk layar admin.
  allProducts: Product[];
  live: boolean;
  promosRead: boolean;
  ratings: Map<number, Rating>;
  popularIds: number[];
  menuOptions: MenuOption[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const ProductsContext = createContext<ProductsContextType | undefined>(undefined);

export function ProductsProvider({ children }: { children: React.ReactNode }) {
  const [allProducts, setProducts] = useState<Product[]>([]);
  const [live, setLive] = useState(false);
  const [promosRead, setPromosRead] = useState(false);
  const [popularIds, setPopularIds] = useState<number[]>([]);
  const [ratings, setRatings] = useState<Map<number, Rating>>(new Map());
  const products = useMemo(() => allProducts.filter((p) => !p.hidden), [allProducts]);
  const [menuOptions, setMenuOptions] = useState<MenuOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const { isOnline } = useConfig();
  const userId = user?.id;

  const loadedOn = useRef(0);

  const load = useCallback(() => {
    loadedOn.current = startOfDay(Date.now());
    setLoading(true);
    setError(null);

    Promise.all([getProducts(), getMenuOptions(), fetchRatings(), fetchPopularIds()])
      .then(([result, options, stars, popular]) => {
        setPopularIds(popular);
        setProducts(result.products);
        setLive(result.live);
        setPromosRead(result.promosRead);
        setRatings(stars);
        setMenuOptions(options);
      })
      .catch((err: Error) => {
        setProducts(localProducts);
        setLive(false);
        setPromosRead(false);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load, userId]);

  // Promo berganti tengah malam WIB. Aplikasi yang sedang terbuka memuat ulang sendiri saat itu...
  useEffect(() => {
    const timer = setTimeout(load, startOfDay(Date.now()) + 86_400_000 - Date.now() + 2000);
    return () => clearTimeout(timer);
  }, [load, allProducts]);

  // ...dan yang ditutup memuat ulang saat dibuka lagi di hari yang berbeda.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && loadedOn.current !== startOfDay(Date.now())) load();
    });
    return () => sub.remove();
  }, [load]);

  useEffect(() => {
    if (isOnline && error) load();
  }, [isOnline]);

  return (
    <ProductsContext.Provider value={{ products, allProducts, live, promosRead, ratings, popularIds, menuOptions, loading, error, reload: load }}>
      {children}
    </ProductsContext.Provider>
  );
}

export function useProducts(): ProductsContextType {
  const context = useContext(ProductsContext);
  if (!context) {
    throw new Error('useProducts harus dipakai di dalam ProductsProvider');
  }
  return context;
}