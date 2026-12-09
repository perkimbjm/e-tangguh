import { describe, expect, it } from 'vitest';
import { DEFAULT_AGE_BANDS, ageGroup, ageInYears, validateAgeBands } from './age-group';

const REF = '2026-12-31';

describe('ageInYears', () => {
  it('menghitung tahun penuh', () => {
    expect(ageInYears('2000-12-31', REF)).toBe(26);
    expect(ageInYears('2001-01-01', REF)).toBe(25);
  });
  it('menerima objek Date (UTC)', () => {
    expect(ageInYears(new Date(Date.UTC(2000, 0, 1)), new Date(Date.UTC(2026, 11, 31)))).toBe(26);
  });
  it('kelahiran 29 Februari', () => {
    expect(ageInYears('2004-02-29', '2026-02-28')).toBe(21);
    expect(ageInYears('2004-02-29', '2026-03-01')).toBe(22);
  });
  it('menolak format salah', () => {
    expect(() => ageInYears('31-12-2000', REF)).toThrow();
  });
});

describe('ageGroup batas', () => {
  it('tepat 5 tahun = anak; sehari kurang = balita', () => {
    expect(ageGroup('2021-12-31', REF)).toBe('anak');
    expect(ageGroup('2022-01-01', REF)).toBe('balita');
  });
  it('tepat 18 tahun = dewasa; sehari kurang = anak', () => {
    expect(ageGroup('2008-12-31', REF)).toBe('dewasa');
    expect(ageGroup('2009-01-01', REF)).toBe('anak');
  });
  it('tepat 60 tahun = lansia; sehari kurang = dewasa', () => {
    expect(ageGroup('1966-12-31', REF)).toBe('lansia');
    expect(ageGroup('1967-01-01', REF)).toBe('dewasa');
  });
  it('bayi lahir pada tanggal acuan = balita', () => {
    expect(ageGroup(REF, REF)).toBe('balita');
  });
  it('menolak tanggal lahir setelah acuan', () => {
    expect(() => ageGroup('2027-01-01', REF)).toThrow();
  });
  it('mengikuti batas khusus tahun anggaran', () => {
    const bands = { childFrom: 6, adultFrom: 19, elderlyFrom: 65 };
    expect(ageGroup('2021-06-01', REF, bands)).toBe('balita');
    expect(ageGroup('1962-06-01', REF, bands)).toBe('dewasa');
  });
});

describe('validateAgeBands', () => {
  it('bawaan sah', () => expect(validateAgeBands(DEFAULT_AGE_BANDS)).toBeNull());
  it('urutan salah ditolak', () =>
    expect(validateAgeBands({ childFrom: 18, adultFrom: 5, elderlyFrom: 60 })).not.toBeNull());
});
