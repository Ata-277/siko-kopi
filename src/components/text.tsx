import React from 'react';
import { Text as RNText, TextInput as RNTextInput, TextInputProps, TextProps } from 'react-native';

import { useT } from '@/context/language';

// Pengganti Text dan TextInput bawaan: isinya mengikuti bahasa yang dipilih pelanggan.
// raw = tulisan orang (ulasan, alamat, pengumuman), ditampilkan apa adanya.
export function Text({ children, raw, accessibilityLabel, ...props }: TextProps & { raw?: boolean }) {
  const t = useT();
  const parts = React.Children.toArray(children);
  const plain = parts.every((p) => typeof p === 'string' || typeof p === 'number');
  return (
    <RNText {...props} accessibilityLabel={accessibilityLabel && t(accessibilityLabel)}>
      {raw ? children : plain ? t(parts.join('')) : React.Children.map(children, (c) => (typeof c === 'string' ? t(c) : c))}
    </RNText>
  );
}

export function TextInput({ placeholder, accessibilityLabel, ...props }: TextInputProps & { ref?: React.Ref<React.ComponentRef<typeof RNTextInput>> }) {
  const t = useT();
  return <RNTextInput {...props} placeholder={placeholder && t(placeholder)} accessibilityLabel={accessibilityLabel && t(accessibilityLabel)} />;
}
