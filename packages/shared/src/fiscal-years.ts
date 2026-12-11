import { z } from 'zod';
import { validateAgeBands } from './spm/age-group';

export const FISCAL_YEAR_STATUSES = ['terbuka', 'final', 'revisi'] as const;
export type FiscalYearStatus = (typeof FISCAL_YEAR_STATUSES)[number];

export const ageBandsSchema = z
  .object({
    childFrom: z.number().int(),
    adultFrom: z.number().int(),
    elderlyFrom: z.number().int(),
  })
  .strict()
  .superRefine((b, ctx) => {
    const msg = validateAgeBands(b);
    if (msg) ctx.addIssue({ code: 'custom', message: msg });
  });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');

export const createFiscalYearSchema = z
  .object({
    year: z.number().int().min(2020).max(2100),
    /**
     * Salin maju dari tahun sumber: kawasan rawan, warga aktif yang disetujui, petugas, peralatan,
     * dan logistik. Kejadian, terdampak, dan koreksi tidak disalin.
     */
    copyFrom: z.number().int().optional(),
  })
  .strict();
export type CreateFiscalYearInput = z.infer<typeof createFiscalYearSchema>;

export const fiscalYearSettingsSchema = z
  .object({
    ageReferenceDate: isoDate.optional(),
    ageBands: ageBandsSchema.optional(),
  })
  .strict()
  .refine((v) => v.ageReferenceDate !== undefined || v.ageBands !== undefined, {
    message: 'Tidak ada pengaturan yang diubah',
  });
export type FiscalYearSettingsInput = z.infer<typeof fiscalYearSettingsSchema>;

export interface FiscalYearDto {
  id: string;
  year: number;
  status: FiscalYearStatus;
  revisionNo: number;
  ageReferenceDate: string;
  ageBands: z.infer<typeof ageBandsSchema>;
  finalizedAt: string | null;
  revisionReason: string | null;
  copiedFromYear: number | null;
  /** Versi himpunan definisi formulir (registri) yang dipakai tahun ini. */
  formSetVersion: string;
  anonymizedAt: string | null;
}

export const revisionSchema = z
  .object({ reason: z.string().trim().min(10, 'Alasan revisi minimal 10 karakter').max(1000) })
  .strict();
export type RevisionInput = z.infer<typeof revisionSchema>;

export interface FiscalYearSnapshotDto {
  revisionNo: number;
  reason: string | null;
  /** Sidik SHA-256 arsip ZIP (heksadesimal). */
  sha256: string;
  archiveSize: number;
  createdAt: string;
  /** Peran pembuat (bukan identitas, agar data pribadi tidak terbuka). */
  createdByRole: string | null;
}

/** Bawaan masa simpan data perorangan setelah finalisasi (app_settings.spm_retention_years). */
export const DEFAULT_RETENTION_YEARS = 5;

export interface RetentionStatusDto {
  year: number;
  status: FiscalYearStatus;
  retentionYears: number;
  finalizedAt: string | null;
  /** Tanggal paling awal anonimisasi boleh dijalankan; null bila tahun belum final. */
  dueAt: string | null;
  anonymizedAt: string | null;
  /** true bila tahun final, sudah jatuh tempo, dan belum dianonimkan. */
  eligible: boolean;
}

export interface AnonymizeResultDto {
  year: number;
  anonymizedAt: string;
  residents: number;
  officers: number;
  personsDeleted: number;
  familiesDeleted: number;
  archivesReplaced: number;
}

export interface CopyForwardSummary {
  hazardZones: number;
  residents: number;
  officers: number;
  equipment: number;
  logistics: number;
}
