import { describe, expect, it } from '@jest/globals';
import { compareVersions, isUpdateAvailable, isUpdateRequired } from '@/lib/version';

describe('versi aplikasi (bab 3 & force upgrade)', () => {
  it('membandingkan versi semantik angka per angka', () => {
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
    expect(compareVersions('2.0.0', '1.99.99')).toBe(1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
  });

  it('mewajibkan update hanya jika versi di bawah minimal', () => {
    expect(isUpdateRequired('1.0.0', '1.1.0')).toBe(true);
    expect(isUpdateRequired('1.1.0', '1.1.0')).toBe(false);
    expect(isUpdateRequired('1.2.0', '1.1.0')).toBe(false);
  });

  it('tidak crash dengan teks versi aneh', () => {
    expect(compareVersions('abc', '0.0.0')).toBe(0);
    expect(isUpdateAvailable('1.0.0-beta', '1.0.1')).toBe(true);
  });
});
