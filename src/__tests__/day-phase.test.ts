import { describe, expect, it } from '@jest/globals';

import { dayPhase } from '@/lib/day-phase';

describe('dayPhase', () => {
  it('berganti tepat di batas jam', () => {
    expect([0, 3, 4, 10, 11, 14, 15, 17, 18, 23].map(dayPhase)).toEqual([
      'malam', 'malam', 'pagi', 'pagi', 'siang', 'siang', 'sore', 'sore', 'malam', 'malam',
    ]);
  });
});
