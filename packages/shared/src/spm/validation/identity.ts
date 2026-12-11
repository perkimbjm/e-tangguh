import { type RowError, rowError } from './error-codes';
import { type CellValue, cellText, normalizeName, parseGender, parseId16 } from './normalize';

/** Baris mentah: nomor kolom formulir → nilai sel. */
export type RawRow = Record<number, CellValue>;

export interface IdentityPart {
  fullName: string;
  isFamilyHead: boolean;
  nik: string | null;
  noNikReason: string | null;
  kk: string | null;
  gender: 'L' | 'P';
  kelurahanText: string;
  kecamatanText: string;
}



export interface RowResult<T> {
  normalized: T | null;
  errors: RowError[];
  warnings: string[];
}

/** Kolom 2-6 dan kelurahan/kecamatan, bersama Form 5.A.1 dan 5.A.2. */
export function parseIdentity(
  raw: RawRow,
  cols: { kel: number; kec: number },
  errors: RowError[],
  warnings: string[],
  allowNoNik: boolean,
): Partial<IdentityPart> {
  const head = normalizeName(raw[2]);
  const member = normalizeName(raw[3]);
  if (!head && !member) errors.push(rowError(2, 'NAMA_KOSONG'));
  if (head && member) {
    errors.push(rowError(3, 'PILIHAN_TIDAK_SAH', 'Isi nama pada kolom 2 (kepala keluarga) ATAU kolom 3 (anggota), bukan keduanya'));
  }
  const nik = parseId16(raw[4]);
  let nikValue: string | null = null;
  let noNikReason: string | null = null;
  if (nik.kind === 'ok') {
    nikValue = nik.value;
    if (nik.fromNumber) warnings.push('NIK berformat angka; pastikan kolom NIK berformat teks agar digit terakhir tidak hilang');
  } else if (nik.kind === 'bad') errors.push(rowError(4, 'NIK_PANJANG'));
  else if (nik.kind === 'reason' && allowNoNik) noNikReason = nik.reason;
  else if (nik.kind === 'reason') errors.push(rowError(4, 'NIK_PANJANG'));
  else if (allowNoNik) errors.push(rowError(4, 'NIK_KOSONG_TANPA_ALASAN', 'NIK kosong; tulis alasannya di kolom NIK, mis. "belum ada: bayi"'));

  const kk = parseId16(raw[5]);
  let kkValue: string | null = null;
  if (kk.kind === 'ok') kkValue = kk.value;
  else if (kk.kind !== 'empty') errors.push(rowError(5, 'KK_PANJANG'));

  const gender = parseGender(raw[6]);
  if (!gender) errors.push(rowError(6, 'PILIHAN_TIDAK_SAH', 'Jenis kelamin harus L atau P'));

  const kelurahanText = cellText(raw[cols.kel]);
  if (!kelurahanText) errors.push(rowError(cols.kel, 'WILAYAH_TIDAK_DIKENAL', 'Kelurahan wajib diisi'));

  return {
    fullName: head || member,
    isFamilyHead: !!head && !member,
    nik: nikValue,
    noNikReason,
    kk: kkValue,
    gender: gender ?? undefined,
    kelurahanText,
    kecamatanText: cellText(raw[cols.kec]),
  };
}
