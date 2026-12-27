import { createContext, useContext, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

// Dipasang SubPage di tiap bagiannya: sudah terlihat atau belum. Di luar itu selalu dianggap terlihat.
export const PartSeen = createContext(true);
export const usePartSeen = () => useContext(PartSeen);

// Bagian halaman yang sudah pernah terlihat di layar, supaya geraknya mulai saat digulir ke sana.
// sheet = pembungkus semua bagian; letak tiap bagian dihitung dari atasnya.
export function useSeen<K extends string>() {
  const at = useRef<{ scroll: number; view: number; sheet: number; parts: Partial<Record<K, { y: number; height: number }>> }>({ scroll: 0, view: 0, sheet: 0, parts: {} });
  const [seen, setSeen] = useState<Partial<Record<K, boolean>>>({});
  const look = () => {
    const { scroll, view, sheet, parts } = at.current;
    // Bagiannya sudah masuk layar, bukan baru tepinya. Yang pendek cukup separuhnya, supaya yang paling bawah tetap terhitung.
    const inside = (p?: { y: number; height: number }) => !!p && sheet + p.y + Math.min(110, p.height / 2) < scroll + view;
    const now = (Object.keys(parts) as K[]).filter((k) => view > 0 && sheet > 0 && inside(parts[k]));
    setSeen((s) => (now.every((k) => s[k]) ? s : { ...s, ...Object.fromEntries(now.map((k) => [k, true])) }));
  };
  return {
    seen,
    scroller: {
      scrollEventThrottle: 64,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { at.current.scroll = e.nativeEvent.contentOffset.y; look(); },
      onLayout: (e: LayoutChangeEvent) => { at.current.view = e.nativeEvent.layout.height; look(); },
    },
    onSheet: (e: LayoutChangeEvent) => { at.current.sheet = e.nativeEvent.layout.y; look(); },
    onPart: (key: K) => (e: LayoutChangeEvent) => { at.current.parts[key] = e.nativeEvent.layout; look(); },
  };
}
