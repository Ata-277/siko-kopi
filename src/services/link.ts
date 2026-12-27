import { dummy, koneksi } from '@/types/dummy';

const BASE_URL = 'https://jsonplaceholder.typicode.com/users';

interface ApiUser {
  name: string;
  website: string;
  email: string;
}

const toDummy = (user: ApiUser): dummy => ({
  nama: user.name,
  web: user.website,
  email: user.email,
});

export function fetchUsers(): Promise<dummy[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server terlalu lama merespons')), 8000);

    fetch(BASE_URL)
      .then((response) => {
        if (response.ok) {
          resolve(response.json().then((list: ApiUser[]) => list.map(toDummy)));
        } else {
          reject(new Error(`Server error: ${response.status}`));
        }
      })
      .catch(() => reject(new Error('Tidak bisa terhubung ke server')))
      .finally(() => clearTimeout(timer));
  });
}

export async function cekKoneksi(): Promise<koneksi> {
  try {
    await fetchUsers();
    return 'konek';
  } catch {
    return 'tidak';
  }
}
