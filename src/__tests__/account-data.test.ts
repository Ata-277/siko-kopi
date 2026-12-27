import { describe, expect, it } from '@jest/globals';

import { accountKey, GUEST, loadAccountData } from '@/lib/account-data';

const isList = (v: unknown): v is string[] => Array.isArray(v);
const setup = (start: Record<string, string[]>) => {
  const box = new Map(Object.entries(start).map(([owner, list]) => [accountKey('k', owner), JSON.stringify(list)]));
  const storage = {
    getItem: async (key: string) => box.get(key) ?? null,
    setItem: async (key: string, value: string) => void box.set(key, value),
    removeItem: async (key: string) => void box.delete(key),
  };
  return { box, load: (owner: string) => loadAccountData(storage, 'k', owner, [] as string[], isList, (own, guest) => [...own, ...guest]) };
};

describe('data di HP dipisah per akun', () => {
  it('akun lain dan tamu tidak melihat data akun sebelumnya, pemiliknya tetap melihat', async () => {
    const { load } = setup({ ata: ['kopi'] });
    expect(await load(GUEST)).toEqual([]);
    expect(await load('budi')).toEqual([]);
    expect(await load('ata')).toEqual(['kopi']);
  });
  it('pilihan tamu pindah sekali saja, ke akun yang masuk', async () => {
    const { load } = setup({ [GUEST]: ['teh'], ata: ['kopi'] });
    expect(await load('ata')).toEqual(['kopi', 'teh']);
    expect(await load('ata')).toEqual(['kopi', 'teh']);
    expect(await load('budi')).toEqual([]);
    expect(await load(GUEST)).toEqual([]);
  });
  it('isi yang rusak dianggap kosong', async () => {
    const { box, load } = setup({});
    box.set(accountKey('k', 'ata'), '{rusak');
    box.set(accountKey('k', 'budi'), '{"a":1}');
    expect(await load('ata')).toEqual([]);
    expect(await load('budi')).toEqual([]);
  });
});
