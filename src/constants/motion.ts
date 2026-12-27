import { Platform } from 'react-native';
import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';

// Satu sumber untuk semua gerak di aplikasi.
// ReduceMotion.System: kalau pengguna menyalakan "Kurangi gerakan" di HP, animasi dilewati.
export const Motion = {
  // Ease-out kuat untuk UI (masuk/keluar); tidak pernah ease-in.
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  easeInOut: Easing.bezier(0.77, 0, 0.175, 1),

  // swap = teks berganti di tempat, tab = penanda bergeser dan isi terbuka/tertutup (skala transitions.dev).
  duration: { press: 120, swap: 150, fast: 180, base: 240, tab: 250 },
  reduceMotion: ReduceMotion.System,
  stagger: 40,
  maxStaggered: 8,

  // Pegas tombol: cepat, tanpa memantul (dipakai puluhan kali per sesi).
  springPress: { damping: 30, stiffness: 600, mass: 0.6, reduceMotion: ReduceMotion.System },
  // Pegas lembut untuk badge/angka: sedikit hidup, bounce kecil.
  springSoft: { damping: 18, stiffness: 260, mass: 0.8, reduceMotion: ReduceMotion.System },
};

// Layout animation (entering/exiting/layout) hanya di Android/iOS.
// shortcut: di web (pratinjau), Reanimated 4.7 kadang meninggalkan elemen di posisi absolut
// setelah animasi masuk sehingga kartu saling tumpuk; aktifkan lagi di web setelah upgrade Reanimated.
export const nativeOnly = Platform.OS !== 'web';

// Item daftar masuk bertahap. Index dibatasi supaya daftar panjang tidak terasa lambat.
export const staggerIn = (index: number) =>
  nativeOnly
    ? FadeInDown.duration(Motion.duration.base)
        .easing(Motion.easeOut)
        .delay(Math.min(index, Motion.maxStaggered) * Motion.stagger)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })
        .reduceMotion(ReduceMotion.System)
    : undefined;

export const fadeIn = nativeOnly
  ? FadeIn.duration(Motion.duration.fast).easing(Motion.easeOut).reduceMotion(ReduceMotion.System)
  : undefined;

export const fadeOut = nativeOnly
  ? FadeOut.duration(Motion.duration.fast).easing(Motion.easeOut).reduceMotion(ReduceMotion.System)
  : undefined;

// Item yang tersisa bergeser rapi saat ada yang dihapus/difilter.
export const layoutShift = nativeOnly
  ? LinearTransition.duration(Motion.duration.base).easing(Motion.easeInOut).reduceMotion(ReduceMotion.System)
  : undefined;
