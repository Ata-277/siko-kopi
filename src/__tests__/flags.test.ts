import { describe, expect, it } from '@jest/globals';
import { DEFAULT_CONFIG, parseConfig } from '@/lib/flags';

describe('remote config & feature flag (bab 2 & 10)', () => {
  it('memakai default kalau data server kosong atau rusak', () => {
    expect(parseConfig(null)).toEqual(DEFAULT_CONFIG);
    expect(parseConfig('bukan array')).toEqual(DEFAULT_CONFIG);
  });

  it('bisa mematikan fitur dari server tanpa rilis ulang', () => {
    const config = parseConfig([
      { key: 'feature_checkout', value: false },
      { key: 'feature_promo_push', value: false },
    ]);
    expect(config.features.checkout).toBe(false);
    expect(config.features.promoPush).toBe(false);
    expect(config.features.orderTracking).toBe(true);
  });

  it('mengabaikan nilai dengan tipe salah (parsing yang kokoh)', () => {
    const config = parseConfig([
      { key: 'feature_checkout', value: 'false' },
      { key: 'min_version', value: 'versi-terbaru' },
      { key: 'update_url', value: 'http://tidak-aman.example' },
      { key: 42, value: true },
    ]);
    expect(config.features.checkout).toBe(true);
    expect(config.minVersion).toBe(DEFAULT_CONFIG.minVersion);
    expect(config.updateUrl).toBe('');
  });

  it('membaca versi minimal dan pesan maintenance', () => {
    const config = parseConfig([
      { key: 'min_version', value: '1.2.0' },
      { key: 'maintenance_message', value: 'Mesin espresso lagi diservis' },
    ]);
    expect(config.minVersion).toBe('1.2.0');
    expect(config.maintenanceMessage).toBe('Mesin espresso lagi diservis');
  });
});
