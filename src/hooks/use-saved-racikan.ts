import { usePreferences } from '@/context/preferences-context';
import { useProducts } from '@/context/products-context';
import type { Product } from '@/data/products';
import { describeRacikan, hasMissingOption, lineKey, optionsPrice, Racikan } from '@/lib/racikan';

// Racikan yang disimpan pelanggan di HP ini.
export function useSavedRacikan() {
  const { saved, toggleSaved } = usePreferences();
  const { products, menuOptions } = useProducts();
  return {
    isSaved: (product: Product, r: Racikan) => saved.some((s) => s.key === lineKey(product.id, r)),
    toggle: (product: Product, r: Racikan) => toggleSaved({ key: lineKey(product.id, r), productId: product.id, options: r.options, note: r.note.trim() }),
    remove: toggleSaved,
    list: saved.flatMap((s) => {
      const product = products.find((p) => p.id === s.productId);
      if (!product) return [];
      return [{
        saved: s,
        product,
        detail: describeRacikan(s, menuOptions),
        price: product.price + optionsPrice(s.options, menuOptions),
        available: product.available !== false && !hasMissingOption(s.options, menuOptions),
      }];
    }),
  };
}
