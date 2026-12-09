import { describe, expect, it } from 'vitest';
import { emergencyStatus } from './emergency-status';

describe('status darurat (Form 5.A.12)', () => {
  const reported = '2026-03-01T08:00:00+08:00';
  it('tanpa penetapan → tidak dikeluarkan', () => expect(emergencyStatus(reported, null)).toBe('tidak_dikeluarkan'));
  it('10 jam setelah laporan → < 24 jam', () => expect(emergencyStatus(reported, '2026-03-01T18:00:00+08:00')).toBe('kurang_24_jam'));
  it('tepat 24 jam → < 24 jam', () => expect(emergencyStatus(reported, '2026-03-02T08:00:00+08:00')).toBe('kurang_24_jam'));
  it('30 jam setelah laporan → > 24 jam', () => expect(emergencyStatus(reported, '2026-03-02T14:00:00+08:00')).toBe('lebih_24_jam'));
});
