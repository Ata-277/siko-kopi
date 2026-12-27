import { describe, expect, it } from '@jest/globals';
import { createBreadcrumbLog } from '@/lib/breadcrumbs';

describe('jejak kejadian untuk laporan crash (bab 6 & 14)', () => {
  it('hanya menyimpan N kejadian terakhir', () => {
    const log = createBreadcrumbLog(3);
    ['a', 'b', 'c', 'd'].forEach((t, i) => log.add(t, '', i));
    expect(log.list().map((b) => b.type)).toEqual(['b', 'c', 'd']);
  });

  it('memotong detail yang terlalu panjang', () => {
    const log = createBreadcrumbLog();
    log.add('nav', 'x'.repeat(500));
    expect(log.list()[0].detail).toHaveLength(200);
  });
});
