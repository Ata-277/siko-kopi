import { router } from 'expo-router';

import { useCart } from '@/context/cart-context';
import { useProducts } from '@/context/products-context';
import { showMessage } from '@/lib/confirm';
import type { Order } from '@/lib/orders-api';
import { racikanFromOrder } from '@/lib/racikan';
import { routes } from '@/lib/routes';

// "Pesan lagi": semua isi pesanan lama masuk keranjang dengan racikan yang sama.
export function useReorder() {
  const { addToCart } = useCart();
  const { products, menuOptions } = useProducts();

  return (order: Order) => {
    const skipped: string[] = [];
    let added = 0;
    for (const item of order.items ?? []) {
      const line = racikanFromOrder(item, products, menuOptions);
      if (line) {
        addToCart(line.product, line.racikan, item.quantity);
        added += 1;
      } else {
        skipped.push(item.product_name);
      }
    }
    if (added > 0) router.navigate(routes.cart);
    if (skipped.length > 0) {
      showMessage(
        added > 0 ? 'Sebagian tidak ditambahkan' : 'Belum bisa pesan lagi',
        `${skipped.join(', ')}: menu atau pilihan racikannya sedang tidak tersedia.`,
      );
    }
  };
}
