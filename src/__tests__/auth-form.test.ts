import { describe, expect, it } from '@jest/globals';

import { checkAll, checkField, cupName, problemOf } from '@/lib/auth-form';

const empty = { nickname: '', nama: '', email: '', password: '' };

describe('formulir masuk dan daftar', () => {
  it('masuk hanya memeriksa email dan kata sandi', () => {
    expect(Object.keys(checkAll(empty, false))).toEqual(['email', 'password']);
    expect(Object.keys(checkAll(empty, true))).toEqual(['nickname', 'nama', 'email', 'password']);
    expect(checkAll({ ...empty, email: ' ata@contoh.test ', password: 'x' }, false)).toEqual({});
  });
  it('aturan panjang kata sandi hanya untuk pendaftar baru', () => {
    expect(checkField('password', 'abc', false)).toBeNull();
    expect(checkField('password', 'abc', true)).toBe('Kurang panjang. Minimal 6 karakter.');
  });
  it('email dan nama panggilan', () => {
    expect(checkField('email', 'ata@', false)).not.toBeNull();
    expect(checkField('nickname', ' Ata  Zaidan ', true)).toBeNull();
    expect(checkField('nickname', 'A', true)).not.toBeNull();
    expect(checkField('nickname', '<Ata>', true)).not.toBeNull();
  });
  it('nama di gelas', () => {
    expect(cupName({ nickname: '', email: 'rani.putri22@contoh.test' }, false)).toBe('Rani');
    expect(cupName({ nickname: '', email: '99ata@contoh.test' }, false)).toBe('');
    expect(cupName({ nickname: ' Rara ', email: 'x@y.z' }, true)).toBe('Rara');
  });
  it('error server menunjuk ke kolomnya kalau jelas', () => {
    expect(problemOf(new Error('Unable to validate email address: invalid format')).field).toBe('email');
    expect(problemOf(new Error('User already registered')).registered).toBe(true);
    expect(problemOf(new Error('apa saja')).field).toBeUndefined();
  });
});
