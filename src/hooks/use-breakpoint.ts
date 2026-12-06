import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

// Breakpoint mobile-first, dipakai semua halaman supaya konsisten:
// mobile < 768 <= tablet < 1280 <= desktop
export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

// Lebar maksimum kolom konten per breakpoint (di mobile = selebar layar)
const PAGE_MAX: Record<Breakpoint, number> = { mobile: 560, tablet: 760, desktop: 1100 };

export function useBreakpoint() {
  const { width: dimWidth } = useWindowDimensions();
  // Web (static render): render pertama harus sama dengan HTML dari server (lebar 0 = mobile),
  // kalau tidak React mempertahankan style server. Lebar asli dibaca setelah mount.
  const [webWidth, setWebWidth] = useState<number>(0);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const update = () => setWebWidth(window.innerWidth);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const width = Platform.OS === 'web' ? webWidth : dimWidth;
  const bp: Breakpoint = width >= 1280 ? 'desktop' : width >= 768 ? 'tablet' : 'mobile';
  const pageMax = PAGE_MAX[bp];
  const pageWidth = Math.min(width, pageMax);

  // Lebar tiap kolom grid agar pas: (lebar isi - jarak antar kolom) / jumlah kolom
  const columnWidth = (cols: number, padding: number, gap: number) =>
    Math.floor((pageWidth - padding * 2 - gap * (cols - 1)) / cols);

  return { width, bp, isMobile: bp === 'mobile', isTablet: bp === 'tablet', isDesktop: bp === 'desktop', pageMax, pageWidth, columnWidth };
}
