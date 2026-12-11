import { describe, expect, it } from 'vitest';
import { IMPORT_ERROR_CODES, type ImportErrorCode } from './error-codes';
import { parseCheck, parseDate, parseGender, parseId16, parsePoor } from './normalize';
import { LAT_COLUMN_KEY, LON_COLUMN_KEY } from './coordinates';
import { type RawRow, residentCreateSchema, validateResidentRow } from './resident-row';
import { parseRtRwFromAddress, normalizeRtRw } from '../rt-rw';

const TODAY = '2026-12-09';
// Data sintetis: kode wilayah 99 tidak dipakai daerah mana pun.
const valid: RawRow = {
  1: 1,
  2: 'Warga Sintetis',
  3: null,
  4: '9900011201900001',
  5: '9900010101000001',
  6: 'L',
  7: 'Banjarmasin',
  8: '12/01/1990',
  9: 'Jl. Contoh No. 1 RT 003 RW 002',
  10: 'Kelurahan Contoh Sungai',
  11: 'Kecamatan Contoh Utara',
  12: 'tidak miskin',
  13: 'tidak',
  14: null,
};

function codes(raw: RawRow): ImportErrorCode[] {
  return validateResidentRow(raw, TODAY).errors.map((e) => e.code);
}

describe('validateResidentRow', () => {
  it('baris sah dinormalisasi', () => {
    const r = validateResidentRow(valid, TODAY);
    expect(r.errors).toEqual([]);
    expect(r.normalized).toMatchObject({
      fullName: 'Warga Sintetis',
      isFamilyHead: true,
      nik: '9900011201900001',
      gender: 'L',
      birthDate: '1990-01-12',
      rt: '3',
      rw: '2',
      isPoor: false,
      hasSpecialNeeds: false,
    });
  });

  it('anggota keluarga pada kolom 3', () => {
    const r = validateResidentRow({ ...valid, 2: null, 3: 'Anak Sintetis' }, TODAY);
    expect(r.normalized?.isFamilyHead).toBe(false);
  });

  // Satu kasus per kode galat pada contracts/import.md yang dapat diperiksa tanpa basis data.
  it('NIK_PANJANG', () => expect(codes({ ...valid, 4: '12345' })).toEqual(['NIK_PANJANG']));
  it('NIK_KOSONG_TANPA_ALASAN', () => expect(codes({ ...valid, 4: null })).toEqual(['NIK_KOSONG_TANPA_ALASAN']));
  it('alasan NIK belum ada diterima', () => {
    const r = validateResidentRow({ ...valid, 4: 'belum ada: bayi' }, TODAY);
    expect(r.errors).toEqual([]);
    expect(r.normalized).toMatchObject({ nik: null, noNikReason: 'belum ada: bayi' });
  });
  it('KK_PANJANG', () => expect(codes({ ...valid, 5: '99000101' })).toEqual(['KK_PANJANG']));
  it('NAMA_KOSONG', () => expect(codes({ ...valid, 2: null, 3: '  ' })).toEqual(['NAMA_KOSONG']));
  it('TANGGAL_TIDAK_SAH: tak terbaca', () => expect(codes({ ...valid, 8: '31/02/1990' })).toEqual(['TANGGAL_TIDAK_SAH']));
  it('TANGGAL_TIDAK_SAH: masa depan', () => expect(codes({ ...valid, 8: '01/01/2027' })).toEqual(['TANGGAL_TIDAK_SAH']));
  it('WILAYAH_TIDAK_DIKENAL bila kelurahan kosong', () => expect(codes({ ...valid, 10: '' })).toEqual(['WILAYAH_TIDAK_DIKENAL']));
  it('PILIHAN_TIDAK_SAH', () => {
    expect(codes({ ...valid, 6: 'X' })).toEqual(['PILIHAN_TIDAK_SAH']);
    expect(codes({ ...valid, 12: 'sedang' })).toEqual(['PILIHAN_TIDAK_SAH']);
    expect(codes({ ...valid, 13: 'mungkin' })).toEqual(['PILIHAN_TIDAK_SAH']);
    expect(codes({ ...valid, 3: 'Dua Nama' })).toEqual(['PILIHAN_TIDAK_SAH']);
  });
  it('KEBUTUHAN_KHUSUS_KOSONG', () => expect(codes({ ...valid, 13: 'ya', 14: '' })).toEqual(['KEBUTUHAN_KHUSUS_KOSONG']));
  it('RT_RW_TIDAK_TERBACA', () => expect(codes({ ...valid, 9: 'Jl. Contoh No. 1' })).toEqual(['RT_RW_TIDAK_TERBACA']));

  it('setiap galat memuat nomor kolom formulir dan pesan', () => {
    const r = validateResidentRow({ ...valid, 4: '1', 6: 'Z' }, TODAY);
    expect(r.errors).toEqual([
      { column: 4, code: 'NIK_PANJANG', message: IMPORT_ERROR_CODES.NIK_PANJANG },
      { column: 6, code: 'PILIHAN_TIDAK_SAH', message: expect.any(String) },
    ]);
  });

  it('NIK berupa angka diterima dengan peringatan', () => {
    const r = validateResidentRow({ ...valid, 4: 6371010101900001 }, TODAY);
    expect(r.normalized?.nik).toBe('6371010101900001');
    expect(r.warnings).toHaveLength(1);
  });
});

describe('normalisasi', () => {
  it('jenis kelamin', () => {
    expect(parseGender('Laki-laki')).toBe('L');
    expect(parseGender('PEREMPUAN')).toBe('P');
    expect(parseGender('?')).toBeNull();
  });
  it('tanggal: Date Excel, nomor seri, dd/mm/yyyy', () => {
    expect(parseDate(new Date(Date.UTC(1990, 0, 12)))).toBe('1990-01-12');
    expect(parseDate(32885)).toBe('1990-01-12');
    expect(parseDate('1/2/2000')).toBe('2000-02-01');
    expect(parseDate('2000-13-01')).toBeNull();
  });
  it('NIK/KK', () => {
    expect(parseId16("'9900 0112.0190-0001")).toEqual({ kind: 'ok', value: '9900011201900001', fromNumber: false });
    expect(parseId16('')).toEqual({ kind: 'empty' });
    expect(parseId16('abc')).toEqual({ kind: 'reason', reason: 'abc' });
  });
  it('ekonomi dan centang', () => {
    expect(parsePoor('Miskin')).toBe(true);
    expect(parsePoor('Tidak Miskin')).toBe(false);
    for (const v of ['v', 'X', '✓', '1', 'Ya']) expect(parseCheck(v)).toBe(true);
    expect(parseCheck(null)).toBe(false);
  });
  it('RT/RW dari alamat', () => {
    expect(parseRtRwFromAddress('Jl. A RT.03/RW.02')).toEqual({ rt: '3', rw: '2' });
    expect(parseRtRwFromAddress('Gg. B rt 7 rw 11')).toEqual({ rt: '7', rw: '11' });
    expect(parseRtRwFromAddress('RT 3/2')).toEqual({ rt: '3', rw: '2' });
    expect(parseRtRwFromAddress('Jl. A')).toBeNull();
    expect(normalizeRtRw('003')).toBe('3');
    expect(normalizeRtRw('000')).toBe('0');
  });
});

describe('residentCreateSchema', () => {
  const ok = {
    nik: '9900011201900001',
    fullName: 'A',
    gender: 'L',
    birthDate: '1990-01-01',
    isFamilyHead: true,
    kelurahanId: '00000000-0000-4000-8000-000000000001',
    rw: '002',
    rt: 3,
    address: 'Jl. A',
    isPoor: false,
    hasSpecialNeeds: false,
    source: 'Pendata',
    sourceDate: '2026-01-01',
  };
  it('menormalisasi RT/RW', () => {
    const r = residentCreateSchema.parse(ok);
    expect([r.rw, r.rt]).toEqual(['2', '3']);
  });
  it('wajib NIK atau alasan', () => {
    expect(residentCreateSchema.safeParse({ ...ok, nik: null }).success).toBe(false);
    expect(residentCreateSchema.safeParse({ ...ok, nik: null, noNikReason: 'bayi baru lahir' }).success).toBe(true);
  });
});

describe('kolom tambahan LINTANG/BUJUR pada Form 5.A.1', () => {
  const withCoords = (lat: unknown, lon: unknown): RawRow =>
    ({ ...valid, [LAT_COLUMN_KEY]: 15, [LON_COLUMN_KEY]: 16, 15: lat, 16: lon }) as RawRow;
  it('titik sah disimpan sebagai homeLocation', () => {
    expect(validateResidentRow(withCoords(-3.3194, '114,5908'), TODAY).normalized?.homeLocation).toEqual({ lat: -3.3194, lon: 114.5908 });
  });
  it('tanpa kolom atau kolom kosong = tanpa titik', () => {
    expect(validateResidentRow(valid, TODAY).normalized?.homeLocation).toBeNull();
    expect(validateResidentRow(withCoords(null, ''), TODAY).normalized?.homeLocation).toBeNull();
  });
  it('titik tertukar, hanya satu terisi, atau bukan angka → KOORDINAT_TIDAK_SAH pada kolomnya', () => {
    for (const [lat, lon] of [[114.59, -3.31], [-3.31, null], ['selatan', 114.59]] as const) {
      const r = validateResidentRow(withCoords(lat, lon), TODAY);
      expect(r.errors.map((e) => e.code)).toEqual(['KOORDINAT_TIDAK_SAH']);
      expect(r.errors[0]?.column).toBe(15);
    }
  });
});

describe('residentCreateSchema: titik koordinat', () => {
  it('menolak titik di luar wilayah layanan', () => {
    const base = {
      nik: '9900011201900001', fullName: 'Warga Sintetis', gender: 'L', birthDate: '1990-01-12',
      kk: null, isFamilyHead: true, kelurahanId: '00000000-0000-4000-8000-000000000001', rw: '2', rt: '3',
      address: 'Jl. Contoh', isPoor: false, hasSpecialNeeds: false, source: 'Survei', sourceDate: '2026-01-02',
    };
    expect(residentCreateSchema.safeParse({ ...base, homeLocation: { lat: -3.32, lon: 114.59 } }).success).toBe(true);
    expect(residentCreateSchema.safeParse({ ...base, homeLocation: { lat: 3.32, lon: 114.59 } }).success).toBe(false);
  });
});

