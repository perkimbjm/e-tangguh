import { z } from 'zod';
import { HAZARD_CODES } from './hazards';

export const OFFICER_POSITIONS = ['kasi_trantibumlinmas', 'babinsa', 'bhabinkamtibmas', 'linmas', 'relawan', 'lainnya'] as const;
export type OfficerPosition = (typeof OFFICER_POSITIONS)[number];
export const EMPLOYMENT_STATUSES = ['pns', 'tni', 'polri', 'satlinmas', 'kontrak', 'non_aparatur'] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];
export const POST_TYPES = ['posko', 'pos_lapangan'] as const;
export type PostType = (typeof POST_TYPES)[number];

export const POSITION_LABEL: Record<OfficerPosition, string> = {
  kasi_trantibumlinmas: 'Kasi Trantibumlinmas kelurahan',
  babinsa: 'Babinsa',
  bhabinkamtibmas: 'Bhabinkamtibmas',
  linmas: 'Linmas',
  relawan: 'Relawan',
  lainnya: 'Lainnya',
};
export const EMPLOYMENT_LABEL: Record<EmploymentStatus, string> = {
  pns: 'PNS',
  tni: 'TNI',
  polri: 'POLRI',
  satlinmas: 'Satlinmas',
  kontrak: 'Tenaga kontrak',
  non_aparatur: 'Non aparatur',
};

/** Status kepegawaian otomatis dari jabatan (data-model.md); `lainnya` memakai isian pengguna. */
const BY_POSITION: Partial<Record<OfficerPosition, EmploymentStatus>> = {
  kasi_trantibumlinmas: 'pns',
  babinsa: 'tni',
  bhabinkamtibmas: 'polri',
  linmas: 'satlinmas',
  relawan: 'non_aparatur',
};

export function employmentFor(position: OfficerPosition, chosen?: EmploymentStatus | null): EmploymentStatus | null {
  return BY_POSITION[position] ?? chosen ?? null;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');
const id16 = z.string().trim().regex(/^\d{16}$/, 'Harus 16 digit angka');

const assignment = {
  position: z.enum(OFFICER_POSITIONS),
  employmentStatus: z.enum(EMPLOYMENT_STATUSES).nullish(),
  dutyKelurahanId: z.string().uuid().nullish(),
  certifications: z.string().trim().max(1000).nullish(),
  isTrcKlb: z.boolean(),
  isTrcPdb: z.boolean(),
  isPpe: z.boolean(),
  isOps: z.boolean(),
  postType: z.enum(POST_TYPES).nullish(),
  postKelurahanId: z.string().uuid().nullish(),
  hazards: z.array(z.enum(HAZARD_CODES)).default([]),
  note: z.string().trim().max(1000).nullish(),
  /** Data diri cadangan bila orang itu tidak tercatat sebagai warga tahun ini. */
  address: z.string().trim().max(500).nullish(),
  isPoor: z.boolean().nullish(),
  hasSpecialNeeds: z.boolean().nullish(),
  specialNeeds: z.string().trim().max(300).nullish(),
};

type AssignmentLike = {
  position?: OfficerPosition;
  employmentStatus?: EmploymentStatus | null;
  dutyKelurahanId?: string | null;
  postType?: PostType | null;
  postKelurahanId?: string | null;
  hasSpecialNeeds?: boolean | null;
  specialNeeds?: string | null;
};

export function assignmentRules(v: AssignmentLike, ctx: z.RefinementCtx): void {
  if (v.position && v.position !== 'lainnya' && !v.dutyKelurahanId) {
    ctx.addIssue({ code: 'custom', path: ['dutyKelurahanId'], message: 'Kelurahan wilayah tugas wajib diisi untuk jabatan ini' });
  }
  if (v.position === 'lainnya' && !v.employmentStatus) {
    ctx.addIssue({ code: 'custom', path: ['employmentStatus'], message: 'Pilih status kepegawaian untuk jabatan lainnya' });
  }
  if (v.postType && !v.postKelurahanId) {
    ctx.addIssue({ code: 'custom', path: ['postKelurahanId'], message: 'Kelurahan lokasi posko/pos lapangan wajib diisi' });
  }
  if (v.hasSpecialNeeds && !v.specialNeeds) {
    ctx.addIssue({ code: 'custom', path: ['specialNeeds'], message: 'Jenis kebutuhan khusus wajib diisi bila berkebutuhan khusus' });
  }
}

export const officerCreateSchema = z
  .object({
    nik: id16.nullish(),
    noNikReason: z.string().trim().min(3).max(200).nullish(),
    kk: id16.nullish(),
    fullName: z.string().trim().min(1, 'Nama wajib diisi').max(200),
    gender: z.enum(['L', 'P']),
    birthPlace: z.string().trim().max(100).nullish(),
    birthDate: isoDate.nullish(),
    ...assignment,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.nik && !v.noNikReason) ctx.addIssue({ code: 'custom', path: ['noNikReason'], message: 'Isi NIK atau alasan NIK belum ada' });
    assignmentRules(v, ctx);
  });
export type OfficerCreateInput = z.infer<typeof officerCreateSchema>;

export const officerUpdateSchema = z
  .object({ rowVersion: z.number().int().min(1), ...assignment })
  .strict()
  .superRefine(assignmentRules);
export type OfficerUpdateInput = z.infer<typeof officerUpdateSchema>;

export const officerListQuerySchema = z
  .object({
    kelurahanId: z.string().uuid().optional(),
    position: z.enum(OFFICER_POSITIONS).optional(),
    q: z.string().trim().min(2).max(100).optional(),
  })
  .strict();
export type OfficerListQuery = z.infer<typeof officerListQuerySchema>;

export interface OfficerDto {
  id: string;
  personId: string;
  volunteerId: string | null;
  fullName: string;
  nikMasked: string | null;
  noNik: boolean;
  gender: 'L' | 'P';
  position: OfficerPosition;
  employmentStatus: EmploymentStatus;
  dutyKelurahanId: string | null;
  dutyKelurahanName: string | null;
  certifications: string | null;
  isTrcKlb: boolean;
  isTrcPdb: boolean;
  isPpe: boolean;
  isOps: boolean;
  postType: PostType | null;
  postKelurahanId: string | null;
  postKelurahanName: string | null;
  hazardMask: number;
  note: string | null;
  /** Orang yang sama juga tercatat sebagai warga kawasan rawan pada tahun ini. */
  isResident: boolean;
  rowVersion: number;
}
