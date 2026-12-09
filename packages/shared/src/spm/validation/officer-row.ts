import type { EmploymentStatus, PostType } from '../officers-api';
import { type RowError, rowError } from './error-codes';
import { type CellValue, cellText, normalizeName, parseCheck, parseDate, parseGender, parseId16, parsePoor, parseYesNo } from './normalize';
import type { RawRow, RowResult } from './resident-row';

export interface OfficerRowNormalized {
  fullName: string;
  nik: string | null;
  noNikReason: string | null;
  kk: string | null;
  gender: 'L' | 'P';
  birthPlace: string | null;
  birthDate: string | null;
  address: string | null;
  kelurahanText: string;
  kecamatanText: string;
  isPoor: boolean | null;
  hasSpecialNeeds: boolean | null;
  specialNeeds: string | null;
  employmentStatus: EmploymentStatus;
  certifications: string | null;
  isTrcKlb: boolean;
  isTrcPdb: boolean;
  isPpe: boolean;
  postType: PostType | null;
  note: string | null;
}

const STATUS_COLS: [number, EmploymentStatus][] = [
  [15, 'pns'],
  [16, 'tni'],
  [17, 'polri'],
  [18, 'satlinmas'],
  [19, 'kontrak'],
  [20, 'non_aparatur'],
];

function check(raw: RawRow, col: number, errors: RowError[]): boolean {
  const v = parseCheck(raw[col] as CellValue);
  if (v === null) errors.push(rowError(col, 'PILIHAN_TIDAK_SAH', 'Isi dengan tanda centang (v) atau kosongkan'));
  return v === true;
}

/** Validasi satu baris Form 5.A.5 (petugas operasi) tanpa akses basis data. */
export function validateOfficerRow(raw: RawRow, today: string): RowResult<OfficerRowNormalized> {
  const errors: RowError[] = [];
  const warnings: string[] = [];
  const fullName = normalizeName(raw[2]);
  if (!fullName) errors.push(rowError(2, 'NAMA_KOSONG'));

  const nik = parseId16(raw[3]);
  let nikValue: string | null = null;
  let noNikReason: string | null = null;
  if (nik.kind === 'ok') {
    nikValue = nik.value;
    if (nik.fromNumber) warnings.push('NIK berformat angka; pastikan kolom NIK berformat teks agar digit terakhir tidak hilang');
  } else if (nik.kind === 'bad') errors.push(rowError(3, 'NIK_PANJANG'));
  else if (nik.kind === 'reason') noNikReason = nik.reason;
  else errors.push(rowError(3, 'NIK_KOSONG_TANPA_ALASAN', 'NIK kosong; tulis alasannya di kolom NIK'));

  const kk = parseId16(raw[4]);
  if (kk.kind !== 'ok' && kk.kind !== 'empty') errors.push(rowError(4, 'KK_PANJANG'));
  const gender = parseGender(raw[5]);
  if (!gender) errors.push(rowError(5, 'PILIHAN_TIDAK_SAH', 'Jenis kelamin harus L atau P'));

  let birthDate: string | null = null;
  if (cellText(raw[7])) {
    birthDate = parseDate(raw[7]);
    if (!birthDate || birthDate > today) errors.push(rowError(7, 'TANGGAL_TIDAK_SAH'));
  }
  const kelurahanText = cellText(raw[9]);
  if (!kelurahanText) errors.push(rowError(9, 'WILAYAH_TIDAK_DIKENAL', 'Kelurahan wajib diisi'));

  const isPoor = cellText(raw[11]) ? parsePoor(raw[11]) : null;
  if (cellText(raw[11]) && isPoor === null) errors.push(rowError(11, 'PILIHAN_TIDAK_SAH', 'Kondisi ekonomi harus "miskin" atau "tidak miskin"'));
  const hasSpecialNeeds = cellText(raw[12]) ? parseYesNo(raw[12]) : null;
  if (cellText(raw[12]) && hasSpecialNeeds === null) errors.push(rowError(12, 'PILIHAN_TIDAK_SAH', 'Berkebutuhan khusus harus "ya" atau "tidak"'));
  const specialNeeds = cellText(raw[13]).slice(0, 300) || null;
  if (hasSpecialNeeds && !specialNeeds) errors.push(rowError(13, 'KEBUTUHAN_KHUSUS_KOSONG'));

  const statuses = STATUS_COLS.filter(([col]) => check(raw, col, errors)).map(([, s]) => s);
  if (statuses.length !== 1) {
    errors.push(rowError(15, 'PILIHAN_TIDAK_SAH', 'Centang tepat satu status petugas (kolom 15-20)'));
  }
  const isTrcKlb = check(raw, 22, errors);
  const isTrcPdb = check(raw, 23, errors);
  const isPpe = check(raw, 24, errors);
  const posko = check(raw, 25, errors);
  const pos = check(raw, 26, errors);
  if (posko && pos) errors.push(rowError(25, 'PILIHAN_TIDAK_SAH', 'Pilih salah satu: posko atau pos lapangan'));

  if (errors.length) return { normalized: null, errors, warnings };
  return {
    normalized: {
      fullName,
      nik: nikValue,
      noNikReason,
      kk: kk.kind === 'ok' ? kk.value : null,
      gender: gender!,
      birthPlace: normalizeName(raw[6]) || null,
      birthDate,
      address: cellText(raw[8]).slice(0, 500) || null,
      kelurahanText,
      kecamatanText: cellText(raw[10]),
      isPoor,
      hasSpecialNeeds,
      specialNeeds,
      employmentStatus: statuses[0]!,
      certifications: cellText(raw[21]).slice(0, 1000) || null,
      isTrcKlb,
      isTrcPdb,
      isPpe,
      postType: posko ? 'posko' : pos ? 'pos_lapangan' : null,
      note: cellText(raw[27]).slice(0, 1000) || null,
    },
    errors,
    warnings,
  };
}
