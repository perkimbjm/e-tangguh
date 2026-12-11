import { HAZARDS } from '../hazards';
import { type RowError, rowError } from './error-codes';
import { type IdentityPart, type RawRow, type RowResult, parseIdentity } from './identity';
import { parseCheck } from './normalize';

/** Kolom formulir jenis kerawanan pertama pada Form 5.A.2 (kolom 9-18, urutan bit HAZARDS). */
export const HAZARD_FIRST_COLUMN = 9;

export interface HazardRowNormalized extends IdentityPart {
  hazardMask: number;
}

/**
 * Validasi dan normalisasi satu baris Form 5.A.2 (kerawanan) tanpa akses basis data: kolom 2-8
 * identitas (hanya untuk pencocokan, tidak mengubah data warga), kolom 9-18 centang jenis
 * bencana → `hazard_mask`. Pencocokan ke warga tahun itu (`WARGA_TIDAK_TERDAFTAR`) dilakukan API.
 */
export function validateHazardRow(raw: RawRow): RowResult<HazardRowNormalized> {
  const errors: RowError[] = [];
  const warnings: string[] = [];
  const id = parseIdentity(raw, { kel: 7, kec: 8 }, errors, warnings, true);
  let mask = 0;
  for (const h of HAZARDS) {
    const col = HAZARD_FIRST_COLUMN + h.bit;
    const v = parseCheck(raw[col]);
    if (v === null) errors.push(rowError(col, 'PILIHAN_TIDAK_SAH', 'Kolom centang hanya berisi v, x, ✓, 1, atau ya'));
    else if (v) mask |= 1 << h.bit;
  }
  if (!errors.length && mask === 0) errors.push(rowError(HAZARD_FIRST_COLUMN, 'KERAWANAN_KOSONG'));
  if (errors.length) return { normalized: null, errors, warnings };
  return { normalized: { ...(id as IdentityPart), hazardMask: mask }, errors, warnings };
}
