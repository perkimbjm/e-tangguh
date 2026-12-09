import { describe, expect, it } from 'vitest';
import { validateOfficerRow } from './officer-row';

const base = { 2: 'Petugas Sintetis', 3: '9900031501900001', 5: 'P', 9: 'Kel Uji', 15: 'v', 23: 'v', 25: 'v', 21: 'Pertolongan pertama' };

describe('validasi baris Form 5.A.5', () => {
  it('baris sah dinormalisasi', () => {
    const r = validateOfficerRow(base, '2026-12-09');
    expect(r.errors).toEqual([]);
    expect(r.normalized).toMatchObject({ employmentStatus: 'pns', isTrcPdb: true, isTrcKlb: false, postType: 'posko', certifications: 'Pertolongan pertama' });
  });
  it('status petugas harus tepat satu', () => {
    expect(validateOfficerRow({ ...base, 16: 'v' }, '2026-12-09').errors.map((e) => e.column)).toContain(15);
    const { 15: _, ...none } = base;
    expect(validateOfficerRow(none, '2026-12-09').normalized).toBeNull();
  });
  it('posko dan pos lapangan tidak boleh keduanya; centang tidak sah ditolak', () => {
    expect(validateOfficerRow({ ...base, 26: 'v' }, '2026-12-09').normalized).toBeNull();
    expect(validateOfficerRow({ ...base, 22: 'mungkin' }, '2026-12-09').errors[0]!.column).toBe(22);
  });
  it('NIK kosong tanpa alasan ditolak; alasan teks diterima', () => {
    expect(validateOfficerRow({ ...base, 3: '' }, '2026-12-09').normalized).toBeNull();
    expect(validateOfficerRow({ ...base, 3: 'belum rekam' }, '2026-12-09').normalized?.noNikReason).toBe('belum rekam');
  });
});
