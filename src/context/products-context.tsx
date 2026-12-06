import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { Product } from '@/data/products';
import { getProducts, localProducts } from '@/services/productService';

interface ProductsContextType {
  products: Product[];
  loading: boolean;
  error: string | null; // terisi kalau API gagal dan kita pakai data lokal
  reload: () => void;
}

const ProductsContext = createContext<ProductsContextType | undefined>(undefined);

export function ProductsProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const userId = user?.id;

  const load = useCallback(() => {
    setLoading(true);
    setError(null);

    getProducts()
      .then((result) => {
        setProducts(result); // resolve: pakai data dari API
      })
      .catch((err: Error) => {
        setProducts(localProducts); // reject: pakai data lokal sebagai cadangan
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, []);

  // Muat ulang tiap user berganti: menu di Supabase cuma bisa dibaca user yang login
  useEffect(() => {
    load();
  }, [load, userId]);

  return (
    <ProductsContext.Provider value={{ products, loading, error, reload: load }}>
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