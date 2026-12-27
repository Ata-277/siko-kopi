import React from 'react';

import { Field } from '@/components/ui';
import { formatRupiah } from '@/data/products';

// Isian uang: yang disimpan hanya angkanya, yang tampil Rp dengan titik ribuan. '' = belum diisi.
export default function MoneyField({ label, value, onChange, hint, digits = 9 }: { label: string; value: string; onChange: (v: string) => void; hint?: string; digits?: number }) {
  return (
    <Field
      label={label}
      value={value === '' ? '' : formatRupiah(Number(value))}
      onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, digits))}
      keyboardType="number-pad"
      placeholder="Rp0"
      hint={hint}
    />
  );
}
