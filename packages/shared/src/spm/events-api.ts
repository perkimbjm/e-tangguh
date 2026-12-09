import { z } from 'zod';
import type { EmergencyStatus } from './emergency-status';
import { HAZARD_CODES, type HazardCode } from './hazards';
import { POST_TYPES, type PostType } from './officers-api';

export const AFFECTED_STATUSES = [
  'meninggal',
  'hilang',
  'medis_darurat',
  'medis_lanjut',
  'selamat',
] as const;
export type AffectedStatus = (typeof AFFECTED_STATUSES)[number];

export const AFFECTED_LABEL: Record<AffectedStatus, string> = {
  meninggal: 'Meninggal',
  hilang: 'Hilang',
  medis_darurat: 'Butuh bantuan medis darurat',
  medis_lanjut: 'Butuh bantuan medis lanjut',
  selamat: 'Selamat',
};

const isoDateTime = z
  .string()
  .datetime({ offset: true, message: 'Format waktu ISO 8601 dengan zona waktu' });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');
const id16 = z
  .string()
  .trim()
  .regex(/^\d{16}$/, 'Harus 16 digit angka');

const eventFields = {
  name: z.string().trim().min(1, 'Nama kejadian wajib diisi').max(300),
  hazardType: z.enum(HAZARD_CODES as unknown as [HazardCode, ...HazardCode[]]),
  occurredAt: isoDateTime,
  reportedAt: isoDateTime,
  locationText: z.string().trim().min(1, 'Lokasi wajib diisi').max(500),
  kelurahanId: z.string().uuid().nullish(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
  emergencyDeclaredAt: isoDateTime.nullish(),
};

type EventShape = { occurredAt: string; reportedAt: string; emergencyDeclaredAt?: string | null; latitude?: number | null; longitude?: number | null };
const isNil = (v: unknown) => v === null || v === undefined;
function eventRules(v: EventShape, ctx: z.RefinementCtx) {
  if (Date.parse(v.reportedAt) < Date.parse(v.occurredAt)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reportedAt'], message: 'Waktu laporan tidak boleh sebelum waktu kejadian' });
  }
  if (v.emergencyDeclaredAt && Date.parse(v.emergencyDeclaredAt) < Date.parse(v.occurredAt)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['emergencyDeclaredAt'], message: 'Penetapan status darurat tidak boleh sebelum kejadian' });
  }
  if (isNil(v.latitude) !== isNil(v.longitude)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['latitude'], message: 'Isi lintang dan bujur bersamaan' });
  }
}

export const eventInputSchema = z.object(eventFields).superRefine(eventRules);
export type EventInput = z.infer<typeof eventInputSchema>;
export const eventUpdateSchema = z.object({ ...eventFields, rowVersion: z.number().int().positive() }).superRefine(eventRules);
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>;

export interface EventDto {
  id: string;
  name: string;
  hazardType: HazardCode;
  occurredAt: string;
  reportedAt: string;
  locationText: string;
  kelurahanId: string | null;
  kelurahanName: string | null;
  latitude: number | null;
  longitude: number | null;
  emergencyDeclaredAt: string | null;
  emergencyStatus: EmergencyStatus;
  affectedCount: number;
  officerCount: number;
  rowVersion: number;
}

/** Warga terdampak: pilih orang yang sudah tercatat (`personId`), atau NIK, atau data minimum tanpa NIK. */
export const affectedCreateSchema = z
  .object({
    personId: z.string().uuid().nullish(),
    nik: id16.nullish(),
    noNikReason: z.string().trim().min(3).max(200).nullish(),
    fullName: z.string().trim().min(1).max(200).nullish(),
    gender: z.enum(['L', 'P']).nullish(),
    birthPlace: z.string().trim().max(100).nullish(),
    birthDate: isoDate.nullish(),
    status: z.enum(AFFECTED_STATUSES),
    isDisplaced: z.boolean().default(false),
    note: z.string().trim().max(500).nullish(),
  })
  .refine((v) => !!v.personId || (!!v.fullName && !!v.gender && (!!v.nik || !!v.noNikReason)), {
    path: ['fullName'],
    message:
      'Pilih warga yang sudah tercatat, atau isi nama, jenis kelamin, dan NIK/alasan tanpa NIK',
  });
export type AffectedCreateInput = z.infer<typeof affectedCreateSchema>;

export const affectedUpdateSchema = z.object({
  status: z.enum(AFFECTED_STATUSES),
  isDisplaced: z.boolean(),
  note: z.string().trim().max(500).nullish(),
  rowVersion: z.number().int().positive(),
});
export type AffectedUpdateInput = z.infer<typeof affectedUpdateSchema>;

export interface AffectedHistoryDto {
  status: AffectedStatus;
  isDisplaced: boolean;
  changedAt: string;
  note: string | null;
}

export interface AffectedDto {
  id: string;
  personId: string;
  fullName: string;
  nikMasked: string | null;
  gender: 'L' | 'P';
  kelurahanName: string | null;
  isResident: boolean;
  status: AffectedStatus;
  isDisplaced: boolean;
  statusUpdatedAt: string;
  rowVersion: number;
  history: AffectedHistoryDto[];
}

export const eventOfficerInputSchema = z
  .object({
    isTrcKlb: z.boolean().default(false),
    isTrcPdb: z.boolean().default(false),
    isPpe: z.boolean().default(false),
    isOps: z.boolean().default(false),
    postType: z.enum(POST_TYPES).nullish(),
    postKecamatanId: z.string().uuid().nullish(),
    postKelurahanId: z.string().uuid().nullish(),
  })
  .refine((v) => !v.postType || !!v.postKecamatanId || !!v.postKelurahanId, {
    path: ['postKelurahanId'],
    message: 'Lokasi pos wajib diisi bila ada pos',
  });
export type EventOfficerInput = z.infer<typeof eventOfficerInputSchema>;

export interface EventOfficerDto {
  officerRecordId: string;
  fullName: string;
  nikMasked: string | null;
  position: string;
  isTrcKlb: boolean;
  isTrcPdb: boolean;
  isPpe: boolean;
  isOps: boolean;
  postType: PostType | null;
  postKecamatanId: string | null;
  postKecamatanName: string | null;
  postKelurahanId: string | null;
  postKelurahanName: string | null;
}
