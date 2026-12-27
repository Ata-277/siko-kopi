export type DayPhase = 'pagi' | 'siang' | 'sore' | 'malam';

export function dayPhase(hour: number): DayPhase {
  if (hour >= 4 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

export const PHASE_TAGLINE: Record<DayPhase, string> = {
  pagi: 'Ngopi dulu biar melek',
  siang: 'Siang-siang enaknya yang dingin',
  sore: 'Ngopi sambil nunggu senja',
  malam: 'Secangkir lagi sebelum tidur?',
};
