import { describe, expect, it } from '@jest/globals';
import { isSafeInAppPath } from '@/lib/routes';

describe('deeplink dari payload notifikasi (bab 4 & 5)', () => {
  it('mengizinkan rute aplikasi yang dikenal', () => {
    expect(isSafeInAppPath('/pesanan/SK-123456')).toBe(true);
    expect(isSafeInAppPath('/product/7')).toBe(true);
    expect(isSafeInAppPath('/menu')).toBe(true);
    // Notifikasi admin membuka dashboard; layar admin sendiri menolak akun non-admin.
    expect(isSafeInAppPath('/admin')).toBe(true);
    expect(isSafeInAppPath('/admin/42')).toBe(true);
    expect(isSafeInAppPath('/patungan')).toBe(true);
    expect(isSafeInAppPath('/pesanan')).toBe(true);
  });

  it('menolak rute asing atau berbahaya', () => {
    expect(isSafeInAppPath('/admin/settings')).toBe(false);
    expect(isSafeInAppPath('/admin/1/../../x')).toBe(false);
    expect(isSafeInAppPath('https://phishing.example')).toBe(false);
    expect(isSafeInAppPath('/product/7/../../admin')).toBe(false);
    expect(isSafeInAppPath(undefined)).toBe(false);
  });
});
