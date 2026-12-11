import { type HazardRowNormalized, type RowError, type SessionUser, rowError } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import type { ImportBatchRow, ResidentRecordRow } from '../../../db/schema';
import { ResidentsRepository } from '../residents/residents.repository';
import { initialApproval } from '../residents/residents.service';
import type { HazardImportRow, ValidatedRow } from './import-validator';

/**
 * Impor Form 5.A.2 (kerawanan tempat tinggal), contracts/import.md "Impor Form 5.A.2":
 * tiap baris dicocokkan ke `resident_records` tahun itu lewat `nik_hash` (warga tanpa NIK:
 * nama + KK). Kolom 9-18 menimpa `hazard_mask` dengan `hazard_source = impor`; kolom data diri
 * hanya dipakai untuk pencocokan dan tidak mengubah data warga. Pada pratinjau, `rowsChanged`
 * = jumlah warga yang kerawanannya berubah, `rowsUnchanged` = sudah sama.
 */
export function matchHazardRow(
  rowNumber: number,
  n: HazardRowNormalized,
  kelurahanId: string,
  existing: ResidentRecordRow | undefined,
  errors: RowError[],
  warnings: string[],
): ValidatedRow {
  if (!existing) {
    errors.push(rowError(n.nik ? 4 : 2, 'WARGA_TIDAK_TERDAFTAR'));
    return { rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
  }
  const normalized: HazardImportRow = { ...n, kelurahanId };
  const outcome = existing.hazardMask === n.hazardMask ? 'sama' : 'berubah';
  return { rowNumber, normalized, errors, warnings, outcome, targetId: existing.id };
}

@Injectable()
export class HazardImportWriter {
  constructor(private readonly residents: ResidentsRepository) {}

  /** Menimpa kerawanan warga yang berubah. Baris dari pendata kembali `menunggu` persetujuan. */
  async write(user: SessionUser, batch: ImportBatchRow, rows: ValidatedRow[]): Promise<void> {
    for (const r of rows) {
      if (r.outcome !== 'berubah') continue;
      const n = r.normalized as HazardImportRow;
      await this.residents.updateVersionless(r.targetId!, {
        hazardMask: n.hazardMask,
        hazardSource: 'impor',
        importBatchId: batch.id,
        ...initialApproval(user),
        approvalNote: null,
      });
    }
  }
}
