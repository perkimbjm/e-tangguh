import { z } from 'zod';
import { AGE_GROUPS } from '../age-group';
import { HAZARD_CODES } from '../hazards';
import { normalizeRtRw, parseRtRwFromAddress } from '../rt-rw';
import { type RowError, rowError } from './error-codes';
import { type HomeLocation, homeLocationSchema, readRowCoordinates } from './coordinates';
import { type IdentityPart, type RawRow, type RowResult, parseIdentity } from './identity';
import { cellText, normalizeName, parseDate, parsePoor, parseYesNo } from './normalize';

export type { IdentityPart, RawRow, RowResult } from './identity';

export interface ResidentRowNormalized extends IdentityPart {
  birthPlace: string | null;
  birthDate: string;
  address: string;
  rw: string;
  rt: string;
  isPoor: boolean;
  hasSpecialNeeds: boolean;
  specialNeeds: string | null;
  /** Titik koordinat rumah dari kolom tambahan LINTANG/BUJUR; null bila tidak diisi. */
  homeLocation: HomeLocation | null;
}

/** Validasi dan normalisasi satu baris Form 5.A.1 tanpa akses basis data. */
export function validateResidentRow(raw: RawRow, today: string): RowResult<ResidentRowNormalized> {
  const errors: RowError[] = [];
  const warnings: string[] = [];
  const id = parseIdentity(raw, { kel: 10, kec: 11 }, errors, warnings, true);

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
  const coords = readRowCoordinates(raw);
  errors.push(...coords.errors);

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
      homeLocation: coords.value,
    },
    errors,
    warnings,
  };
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
  /** Titik koordinat rumah (hanya operator/admin BPBD; ditolak API untuk pendata). null = hapus. */
  homeLocation: homeLocationSchema.nullish(),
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
