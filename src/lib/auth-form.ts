export type AuthField = 'nickname' | 'nama' | 'email' | 'password';
export type AuthValues = Record<AuthField, string>;
export type FieldErrors = Partial<Record<AuthField, string>>;

export const NICKNAME_MAX = 15;
export const PASSWORD_MIN = 6;
// Nama panggilan dipakai barista saat memanggil pesanan: huruf, angka, spasi.
const NICKNAME_PATTERN = /^[\p{L}0-9 ]{2,15}$/u;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

export const cleanNickname = (v: string) => v.trim().replace(/\s+/g, ' ');

// Aturan daftar tidak dipakai saat masuk: akun lama tidak boleh ditolak oleh aturan baru.
export function checkField(field: AuthField, value: string, registering: boolean): string | null {
  const v = value.trim();
  switch (field) {
    case 'nickname':
      if (!v) return 'Isi nama panggilanmu.';
      return NICKNAME_PATTERN.test(cleanNickname(value)) ? null : 'Pakai 2–15 huruf, angka, atau spasi.';
    case 'nama':
      return v ? null : 'Isi nama lengkapmu.';
    case 'email':
      if (!v) return 'Isi emailmu.';
      return EMAIL_PATTERN.test(v) ? null : 'Tulis lengkap, contohnya nama@email.com.';
    case 'password':
      if (!v) return 'Isi kata sandimu.';
      return registering && v.length < PASSWORD_MIN ? 'Kurang panjang. Minimal 6 karakter.' : null;
  }
}

export const fieldsFor = (registering: boolean): AuthField[] => (registering ? ['nickname', 'nama', 'email', 'password'] : ['email', 'password']);

export function checkAll(values: AuthValues, registering: boolean): FieldErrors {
  const errors: FieldErrors = {};
  for (const f of fieldsFor(registering)) {
    const error = checkField(f, values[f], registering);
    if (error) errors[f] = error;
  }
  return errors;
}

export interface AuthProblem {
  text: string;
  // Ditampilkan di kolomnya kalau penyebabnya jelas satu kolom.
  field?: AuthField;
  registered?: boolean;
}

export function problemOf(error: unknown): AuthProblem {
  const raw = error instanceof Error ? error.message : '';
  if (raw.includes('Invalid login credentials')) return { text: 'Email atau kata sandinya belum cocok. Coba ketik ulang.' };
  if (raw.includes('already registered')) return { text: 'Email ini sudah punya akun. Masuk saja pakai email ini.', registered: true };
  if (raw.includes('Email not confirmed')) return { text: 'Emailmu belum dikonfirmasi. Buka tautan yang kami kirim ke emailmu, lalu masuk lagi.' };
  if (raw.includes('at least 6 characters')) return { field: 'password', text: 'Kurang panjang. Minimal 6 karakter.' };
  if (raw.includes('invalid format') || raw.includes('Unable to validate email')) return { field: 'email', text: 'Tulis lengkap, contohnya nama@email.com.' };
  if (raw.includes('Signups not allowed')) return { text: 'Pendaftaran sedang ditutup. Kamu tetap bisa lihat menu tanpa akun.' };
  if (raw.includes('rate limit')) return { text: 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.' };
  if (raw.includes('Failed to fetch') || raw.includes('Network request failed')) return { text: 'Internetmu terputus. Sambungkan lagi, lalu coba lagi.' };
  return { text: 'Belum berhasil karena gangguan di sistem kami. Coba lagi beberapa saat lagi.' };
}

// Nama di stiker gelas. Saat masuk belum ada nama, jadi diambil dari huruf pertama di depan email.
export function cupName(values: Pick<AuthValues, 'nickname' | 'email'>, registering: boolean): string {
  if (registering) return cleanNickname(values.nickname);
  const word = /^\p{L}+/u.exec(values.email.trim())?.[0] ?? '';
  return word.length < 2 ? '' : (word[0].toUpperCase() + word.slice(1).toLowerCase()).slice(0, NICKNAME_MAX);
}
