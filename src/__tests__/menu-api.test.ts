import { describe, expect, it, jest } from '@jest/globals';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { validateProduct } from '@/lib/menu-api';

describe('validateProduct', () => {
  it('menerima menu yang valid', () => {
    expect(validateProduct({ name: 'Kopi Pandan', price: 20000, description: 'Kopi susu pandan.' })).toBeNull();
  });
  it('menolak nama, harga, dan deskripsi di luar batas', () => {
    expect(validateProduct({ name: ' K ', price: 20000 })).toMatch(/Nama/);
    expect(validateProduct({ name: 'Kopi', price: 500 })).toMatch(/Harga/);
    expect(validateProduct({ name: 'Kopi', price: 20250 })).toMatch(/kelipatan/);
    expect(validateProduct({ name: 'Kopi', price: 20000, description: 'x'.repeat(141) })).toMatch(/Deskripsi/);
  });
});
