import { z } from 'zod';
import type { RowError } from './validation/error-codes';

export const IMPORT_FORMS = ['5.A.1', '5.A.2', '5.A.5'] as const;
export type ImportFormCode = (typeof IMPORT_FORMS)[number];
export const IMPORT_OUTCOMES = ['baru', 'berubah', 'sama', 'ditolak'] as const;
export type ImportOutcome = (typeof IMPORT_OUTCOMES)[number];
export const IMPORT_STATUSES = ['divalidasi', 'dikonfirmasi', 'dibatalkan'] as const;

export const importUploadSchema = z
  .object({ formCode: z.enum(IMPORT_FORMS), sheetName: z.string().max(100).optional() })
  .strict();

export interface RegionChoice {
  /** Ejaan kelurahan pada berkas (dinormalisasi huruf kecil). */
  spelling: string;
  rows: number;
  candidates: { id: string; name: string; score: number }[];
  chosenId: string | null;
}

export interface ImportPreview {
  id: string;
  formCode: ImportFormCode;
  status: (typeof IMPORT_STATUSES)[number];
  rowsTotal: number;
  rowsNew: number;
  rowsChanged: number;
  rowsUnchanged: number;
  rowsRejected: number;
  regionChoices: RegionChoice[];
  /** Peringatan tingkat berkas, mis. sidik berkas pernah dikonfirmasi. */
  warnings: string[];
  errors: { rowNumber: number; errors: RowError[] }[];
  rowWarnings: { rowNumber: number; warnings: string[] }[];
  createdAt: string;
  confirmedAt: string | null;
}

export const regionMappingSchema = z
  .object({
    choices: z
      .array(z.object({ spelling: z.string().min(1).max(200), kelurahanId: z.string().uuid() }).strict())
      .min(1),
  })
  .strict();
export type RegionMappingInput = z.infer<typeof regionMappingSchema>;
