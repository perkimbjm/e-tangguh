import { form5A1 } from '@etangguh/shared';
import type { ExportSheet } from '../export-types';
import type { ExportResident } from './resident-source';

const AGE_LABEL = { balita: 'Balita', anak: 'Anak', lansia: 'Lansia', dewasa: '' } as const;

function ddmmyyyy(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Form 5.A.1: kepala keluarga pada kolom 2, anggota pada kolom 3; kolom 15 = umur rentan. */
export function form5A1Sheet(rows: ExportResident[]): ExportSheet {
  return {
    form: form5A1,
    notes: rows.length ? [] : ['Belum ada data warga yang disetujui.'],
    rows: rows.map((r, i) => [
      i + 1,
      r.isFamilyHead ? r.fullName : '',
      r.isFamilyHead ? '' : r.fullName,
      r.nik ?? '',
      r.kk ?? '',
      r.gender,
      r.birthPlace ?? '',
      ddmmyyyy(r.birthDate),
      r.address,
      r.kelurahan,
      r.kecamatan,
      r.isPoor ? 'miskin' : 'tidak miskin',
      r.hasSpecialNeeds ? 'ya' : 'tidak',
      r.specialNeeds ?? '',
      AGE_LABEL[r.ageGroup],
    ]),
  };
}
