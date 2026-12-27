import { expect, it } from '@jest/globals';

import { scannedTable, setScannedTable } from '@/lib/table-session';

it('nomor meja bertahan selama kunjungan, lalu kedaluwarsa', () => {
  setScannedTable('07', 0);
  expect(scannedTable(60_000)?.table).toBe('07');
  expect(scannedTable(60_000)).toBe(scannedTable(120_000));
  expect(scannedTable(3 * 3600_000)).toBeNull();
  setScannedTable(null);
  expect(scannedTable(0)).toBeNull();
});
