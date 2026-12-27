// Data yang disimpan di HP dipisah per akun, supaya tidak terbawa waktu orang lain masuk di HP yang sama.
export const GUEST = 'tamu';
export const accountKey = (key: string, owner: string) => `${key}:${owner}`;

interface Storage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const parse = <T>(raw: string | null, valid: (value: unknown) => value is T): T | null => {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return valid(value) ? value : null;
  } catch {
    return null;
  }
};

// Yang dipilih selagi jadi tamu ikut pindah ke akun yang masuk, lalu hilang dari tempat tamu.
export async function loadAccountData<T>(storage: Storage, key: string, owner: string, empty: T, valid: (value: unknown) => value is T, merge: (own: T, guest: T) => T): Promise<T> {
  const [ownRaw, guestRaw] = await Promise.all([storage.getItem(accountKey(key, owner)), storage.getItem(accountKey(key, GUEST))]);
  const own = parse(ownRaw, valid);
  if (owner === GUEST) return own ?? empty;
  const guest = parse(guestRaw, valid);
  if (!guest) return own ?? empty;
  const merged = merge(own ?? empty, guest);
  await storage.setItem(accountKey(key, owner), JSON.stringify(merged));
  await storage.removeItem(accountKey(key, GUEST));
  return merged;
}
