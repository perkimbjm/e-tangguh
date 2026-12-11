import { z } from 'zod';
import type { AgeGroup } from './age-group';
import { HAZARD_CODES } from './hazards';
import { normalizeRtRw } from './rt-rw';

export const APPROVAL_STATUSES = ['menunggu', 'disetujui', 'dikembalikan'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
export const INACTIVE_REASONS = ['meninggal', 'pindah', 'lainnya'] as const;
export const HAZARD_ZONE_BASES = ['krb', 'keputusan_bpbd'] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');
const rtRwOpt = z
  .union([z.string(), z.number()])
  .transform((v) => normalizeRtRw(v))
  .refine((v): v is string => v !== null, 'RT/RW tidak sah');

// ---- Kawasan rawan ----

export const hazardZoneInputSchema = z
  .object({
    kelurahanId: z.string().uuid(),
    rw: rtRwOpt,
    /** null = seluruh RW */
    rt: rtRwOpt.nullable(),
    hazards: z.array(z.enum(HAZARD_CODES)).min(1, 'Minimal satu jenis bencana'),
    basis: z.enum(HAZARD_ZONE_BASES),
    basisRef: z.string().trim().min(3, 'Nomor/judul dokumen dasar wajib diisi').max(300),
  })
  .strict();
export type HazardZoneInput = z.infer<typeof hazardZoneInputSchema>;

export interface HazardZoneDto {
  id: string;
  kelurahanId: string;
  kelurahanName: string;
  rw: string;
  rt: string | null;
  hazardMask: number;
  basis: (typeof HAZARD_ZONE_BASES)[number];
  basisRef: string;
}

// ---- Warga ----

const residentListFields = z
  .object({
    kelurahanId: z.string().uuid().optional(),
    rw: rtRwOpt.optional(),
    rt: rtRwOpt.optional(),
    status: z.enum(APPROVAL_STATUSES).optional(),
    q: z.string().trim().min(2).max(100).optional(),
    nik: z
      .string()
      .trim()
      .regex(/^\d{16}$/, 'NIK harus 16 digit')
      .optional(),
    batchId: z.string().uuid().optional(),
    active: z.enum(['ya', 'tidak', 'semua']).default('ya'),
    cursor: z.string().max(500).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

/**
 * Filter daftar warga lewat query string. Sengaja TANPA `nik`: NIK tidak boleh muncul di URL
 * (log akses, riwayat peramban). Pencarian NIK memakai `POST /:fy/residents/search`.
 */
export const residentListQuerySchema = residentListFields.omit({ nik: true });
/** Badan `POST /:fy/residents/search`: filter yang sama ditambah `nik` (cocok persis). */
export const residentSearchSchema = residentListFields;
export type ResidentListQuery = z.infer<typeof residentSearchSchema>;

/** Baris daftar: NIK/KK tersamar; tanpa alamat, kondisi ekonomi, dan kebutuhan khusus. */
export interface ResidentListItem {
  id: string;
  personId: string;
  fullName: string;
  nikMasked: string | null;
  noNik: boolean;
  kkMasked: string | null;
  isFamilyHead: boolean;
  gender: 'L' | 'P';
  kelurahanId: string;
  kelurahanName: string;
  rw: string;
  rt: string;
  ageGroup: AgeGroup;
  hazardMask: number;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  rowVersion: number;
}

export interface ResidentListPage {
  items: ResidentListItem[];
  nextCursor: string | null;
}

/** Rincian untuk peran berwenang; pembukaannya tercatat audit. */
export interface ResidentDetail extends ResidentListItem {
  nik: string | null;
  noNikReason: string | null;
  kk: string | null;
  birthPlace: string | null;
  birthDate: string | null;
  address: string;
  isPoor: boolean;
  hasSpecialNeeds: boolean;
  specialNeeds: string | null;
  ageGroupOverrideReason: string | null;
  inactiveReason: (typeof INACTIVE_REASONS)[number] | null;
  inactiveDate: string | null;
  approvalNote: string | null;
  source: string;
  sourceDate: string;
  importBatchId: string | null;
  /**
   * Titik koordinat rumah (WGS84). Hanya ada pada respons untuk operator/admin BPBD dan
   * super admin; bagi pendata kelurahan kunci ini tidak dikirim sama sekali.
   */
  homeLocation?: { lat: number; lon: number } | null;
}

export interface ResidentSaveResult {
  resident: ResidentDetail;
  /** Kemungkinan catatan ganda untuk orang tanpa NIK. */
  duplicateCandidates: { personId: string; fullName: string; birthDate: string | null }[];
}

export const residentDeactivateSchema = z
  .object({ reason: z.enum(INACTIVE_REASONS), date: isoDate, rowVersion: z.number().int().min(1) })
  .strict();
export type ResidentDeactivateInput = z.infer<typeof residentDeactivateSchema>;

const selector = {
  batchId: z.string().uuid().optional(),
  kelurahanId: z.string().uuid().optional(),
  ids: z.array(z.string().uuid()).min(1).max(5000).optional(),
};
const exactlyOne = (v: { batchId?: string; kelurahanId?: string; ids?: string[] }) =>
  [v.batchId, v.kelurahanId, v.ids].filter((x) => x !== undefined).length === 1;

export const approveSchema = z
  .object(selector)
  .strict()
  .refine(exactlyOne, { message: 'Pilih tepat satu: batchId, kelurahanId, atau ids' });
export type ApproveInput = z.infer<typeof approveSchema>;

export const returnSchema = z
  .object({
    ...selector,
    note: z.string().trim().min(3, 'Catatan pengembalian wajib diisi').max(1000),
  })
  .strict()
  .refine(exactlyOne, { message: 'Pilih tepat satu: batchId, kelurahanId, atau ids' });
export type ReturnInput = z.infer<typeof returnSchema>;

export interface CompletenessRow {
  kelurahanId: string;
  kelurahanName: string;
  total: number;
  pending: number;
  returned: number;
  incomplete: number;
  withoutNik: number;
}

// ---- Pembetulan dan penggabungan ----

export const correctionCreateSchema = z
  .object({
    personId: z.string().uuid(),
    requestedVia: z.string().trim().min(2).max(100),
    message: z.string().trim().min(5).max(2000),
  })
  .strict();
export type CorrectionCreateInput = z.infer<typeof correctionCreateSchema>;

export const correctionResolveSchema = z
  .object({
    status: z.enum(['diterima', 'ditolak']),
    resolutionNote: z.string().trim().min(3).max(2000),
  })
  .strict();
export type CorrectionResolveInput = z.infer<typeof correctionResolveSchema>;

export const mergePersonSchema = z.object({ targetId: z.string().uuid() }).strict();
export type MergePersonInput = z.infer<typeof mergePersonSchema>;
