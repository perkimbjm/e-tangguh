import { form5A2, HAZARDS } from '@etangguh/shared';
import type { ExportSheet } from '../export-types';
import type { ExportResident } from './resident-source';

/**
 * Form 5.A.2: centang kerawanan dari bit `hazard_mask`; nomor variasi = peringkat bitmask berbeda
 * dalam tahun itu (urut naik); peran warga = ✓. Peran aparatur dan petugas operasi (kol. 21-22)
 * diisi setelah modul petugas/aparatur (US3) tersedia.
 */
export function form5A2Sheet(rows: ExportResident[], yearVariations: number[]): ExportSheet {
  const rank = new Map(yearVariations.map((m, i) => [m, i + 1]));
  return {
    form: form5A2,
    notes: ['Kolom 21-22 (peran aparatur dan petugas operasi) diisi setelah modul petugas/aparatur tersedia.'],
    rows: rows.map((r, i) => [
      i + 1,
      r.isFamilyHead ? r.fullName : '',
      r.isFamilyHead ? '' : r.fullName,
      r.nik ?? '',
      r.kk ?? '',
      r.gender,
      r.kelurahan,
      r.kecamatan,
      ...HAZARDS.map((h) => (r.hazardMask & (1 << h.bit)) !== 0),
      rank.get(r.hazardMask) ?? '',
      true,
      null,
      null,
    ]),
  };
}
