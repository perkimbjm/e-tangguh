import { describe, expect, it } from 'vitest';
import { HAZARD_FIRST_COLUMN, validateHazardRow } from './hazard-row';
import type { RawRow } from './identity';

// Data sintetis: kode wilayah 99 tidak dipakai daerah mana pun.
const base: RawRow = { 2: 'Warga Sintetis', 4: '9900011201900001', 6: 'P', 7: 'Kel', 8: 'Kec', 11: 'v', 15: '✓' };

describe('validateHazardRow (Form 5.A.2)', () => {
  it('membaca centang kolom 9-18 menjadi bitmask', () => {
    const r = validateHazardRow(base);
    expect(r.errors).toEqual([]);
    expect(r.normalized?.hazardMask).toBe((1 << 2) | (1 << 6));
    expect(r.normalized?.nik).toBe('9900011201900001');
  });

  it('seluruh jenis kerawanan dapat dicentang (mask 1023)', () => {
    const all: RawRow = { ...base };
    for (let c = HAZARD_FIRST_COLUMN; c < HAZARD_FIRST_COLUMN + 10; c++) all[c] = 'ya';
    expect(validateHazardRow(all).normalized?.hazardMask).toBe(1023);
  });

  it('tanpa centang → KERAWANAN_KOSONG pada kolom 9', () => {
    const r = validateHazardRow({ ...base, 11: null, 15: null });
    expect(r.errors).toEqual([expect.objectContaining({ code: 'KERAWANAN_KOSONG', column: 9 })]);
  });

  it('nilai centang asing ditolak pada kolomnya', () => {
    const r = validateHazardRow({ ...base, 12: 'mungkin' });
    expect(r.errors[0]).toMatchObject({ code: 'PILIHAN_TIDAK_SAH', column: 12 });
  });

  it('NIK salah panjang ditolak; galat tidak memuat nilai sel', () => {
    const r = validateHazardRow({ ...base, 4: '99000112' });
    expect(r.errors[0]).toMatchObject({ code: 'NIK_PANJANG', column: 4 });
    expect(JSON.stringify(r.errors)).not.toContain('99000112');
  });
});
