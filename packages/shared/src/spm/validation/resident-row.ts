import { z } from 'zod';
import { AGE_GROUPS } from '../age-group';
import { HAZARDS, HAZARD_CODES } from '../hazards';
import { normalizeRtRw, parseRtRwFromAddress } from '../rt-rw';
import { type RowError, rowError } from './error-codes';
import {
  type CellValue,
  cellText,
  normalizeName,
  parseCheck,
  parseDate,
  parseGender,
  parseId16,
  parsePoor,
  parseYesNo,
} from './normalize';

/** Baris mentah: nomor kolom formulir → nilai sel. */
export type RawRow = Record<number, CellValue>;

interface IdentityPart {
  fullName: string;
  isFamilyHead: boolean;
  nik: string | null;
  noNikReason: string | null;
  kk: string | null;
  gender: 'L' | 'P';
  kelurahanText: string;
  kecamatanText: string;
}

export interface ResidentRowNormalized extends IdentityPart {
  birthPlace: string | null;
  birthDate: string;
  address: string;
  rw: string;
  rt: string;
  isPoor: boolean;
  hasSpecialNeeds: boolean;
  specialNeeds: string | null;
}

export interface HazardRowNormalized extends IdentityPart {
  hazardMask: number;
}

export interface RowResult<T> {
  normalized: T | null;
  errors: RowError[];
  warnings: string[];
}

/** Kolom 2-6 dan kelurahan/kecamatan, bersama Form 5.A.1 dan 5.A.2. */
function identity(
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

/** Validasi dan normalisasi satu baris Form 5.A.1 tanpa akses basis data. */
export function validateResidentRow(raw: RawRow, today: string): RowResult<ResidentRowNormalized> {
  const errors: RowError[] = [];
  const warnings: string[] = [];
  const id = identity(raw, { kel: 10, kec: 11 }, errors, warnings, true);

  const birthDate = parseDate(raw[8]);
  if (!birthDate || birthDate > today) errors.push(rowError(8, 'TANGGAL_TIDAK_SAH'));

  const address = cellText(raw[9]).slice(0, 500);
  const rtrw = parseRtRwFromAddress(address);
  if (!rtrw) errors.push(rowError(9, 'RT_RW_TIDAK_TERBACA', 'Tulis RT dan RW pada alamat, mis. "Jl. Contoh RT 003 RW 002"'));

  const isPoor = parsePoor(raw[12]);
  if (isPoor === null) errors.push(rowError(12, 'PILIHAN_TIDAK_SAH', 'Kondisi ekonomi harus "miskin" atau "tidak miskin"'));
  const hasSpecialNeeds = parseYesNo(raw[13]);
  if (hasSpecialNeeds === null) errors.push(rowError(13, 'PILIHAN_TIDAK_SAH', 'Berkebutuhan khusus harus "ya" atau "tidak"'));
  const specialNeeds = cellText(raw[14]).slice(0, 300) || null;
  if (hasSpecialNeeds && !specialNeeds) errors.push(rowError(14, 'KEBUTUHAN_KHUSUS_KOSONG'));

  if (errors.length) return { normalized: null, errors, warnings };
  return {
    normalized: {
      ...(id as IdentityPart),
      birthPlace: normalizeName(raw[7]) || null,
      birthDate: birthDate!,
      address,
      rt: rtrw!.rt,
      rw: rtrw!.rw,
      isPoor: isPoor!,
      hasSpecialNeeds: hasSpecialNeeds!,
      specialNeeds: hasSpecialNeeds ? specialNeeds : null,
    },
    errors,
    warnings,
  };
}

/** Validasi baris Form 5.A.2 (kerawanan): kolom 9-18 centang jenis bencana. */
export function validateHazardRow(raw: RawRow): RowResult<HazardRowNormalized> {
  const errors: RowError[] = [];
  const warnings: string[] = [];
  const id = identity(raw, { kel: 7, kec: 8 }, errors, warnings, true);
  let mask = 0;
  for (const h of HAZARDS) {
    const col = 9 + h.bit;
    const v = parseCheck(raw[col]);
    if (v === null) errors.push(rowError(col, 'PILIHAN_TIDAK_SAH', 'Kolom centang hanya berisi v, x, ✓, 1, atau ya'));
    else if (v) mask |= 1 << h.bit;
  }
  if (!errors.length && mask === 0) errors.push(rowError(9, 'PILIHAN_TIDAK_SAH', 'Centang minimal satu jenis kerawanan'));
  if (errors.length) return { normalized: null, errors, warnings };
  return { normalized: { ...(id as IdentityPart), hazardMask: mask }, errors, warnings };
}

// ---- Skema isian manual (API) ----

const id16 = z.string().trim().transform((s) => s.replace(/[\s.-]/g, '')).pipe(z.string().regex(/^\d{16}$/, 'Harus 16 digit angka'));
const rtRw = z
  .union([z.string(), z.number()])
  .transform((v) => normalizeRtRw(v))
  .refine((v): v is string => v !== null, 'RT/RW tidak sah');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');

const residentFields = {
  kk: id16.nullish(),
  isFamilyHead: z.boolean(),
  kelurahanId: z.string().uuid(),
  rw: rtRw,
  rt: rtRw,
  address: z.string().trim().min(3, 'Alamat wajib diisi').max(500),
  isPoor: z.boolean(),
  hasSpecialNeeds: z.boolean(),
  specialNeeds: z.string().trim().max(300).nullish(),
  /** Koreksi jenis kerawanan; kosong = mengikuti kawasan. */
  hazards: z.array(z.enum(HAZARD_CODES)).min(1, 'Minimal satu jenis kerawanan').optional(),
  ageGroupOverride: z
    .object({ group: z.enum(AGE_GROUPS), reason: z.string().trim().min(3, 'Alasan koreksi wajib diisi').max(300) })
    .strict()
    .nullish(),
  source: z.string().trim().min(2, 'Sumber data wajib diisi').max(200),
  sourceDate: isoDate,
};

const SPECIAL_NEEDS_MESSAGE = 'Jenis kebutuhan khusus wajib diisi bila berkebutuhan khusus';

const specialNeedsRule = (v: { hasSpecialNeeds?: boolean; specialNeeds?: string | null }, ctx: z.RefinementCtx) => {
  if (v.hasSpecialNeeds && !v.specialNeeds) {
    ctx.addIssue({ code: 'custom', path: ['specialNeeds'], message: SPECIAL_NEEDS_MESSAGE });
  }
};

export const residentCreateSchema = z
  .object({
    nik: id16.nullish(),
    noNikReason: z.string().trim().min(3).max(200).nullish(),
    fullName: z.string().trim().min(1, 'Nama wajib diisi').max(200),
    gender: z.enum(['L', 'P']),
    birthPlace: z.string().trim().max(100).nullish(),
    birthDate: isoDate,
    ...residentFields,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.nik && !v.noNikReason) {
      ctx.addIssue({ code: 'custom', path: ['noNikReason'], message: 'Isi NIK atau alasan NIK belum ada' });
    }
    specialNeedsRule(v, ctx);
  });
export type ResidentCreateInput = z.infer<typeof residentCreateSchema>;

export const residentUpdateSchema = z
  .object({ rowVersion: z.number().int().min(1), ...residentFields })
  .partial()
  .required({ rowVersion: true })
  .strict()
  .superRefine(specialNeedsRule);
export type ResidentUpdateInput = z.infer<typeof residentUpdateSchema>;
