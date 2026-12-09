import { ROLES } from '@etangguh/shared';
import { pgEnum } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('user_role', ROLES);
export const regionLevelEnum = pgEnum('region_level', ['kecamatan', 'kelurahan']);
export const fileKindEnum = pgEnum('file_kind', [
  'foto',
  'bukti',
  'izin_wali',
  'impor',
  'arsip',
  'dokumen',
]);
export const genderEnum = pgEnum('gender', ['L', 'P']);
export const fiscalYearStatusEnum = pgEnum('fiscal_year_status', ['terbuka', 'final', 'revisi']);
export const hazardZoneBasisEnum = pgEnum('hazard_zone_basis', ['krb', 'keputusan_bpbd']);
export const ageGroupEnum = pgEnum('age_group', ['balita', 'anak', 'dewasa', 'lansia']);
export const inactiveReasonEnum = pgEnum('inactive_reason', ['meninggal', 'pindah', 'lainnya']);
export const approvalStatusEnum = pgEnum('approval_status', ['menunggu', 'disetujui', 'dikembalikan']);
export const importStatusEnum = pgEnum('import_status', ['divalidasi', 'dikonfirmasi', 'dibatalkan']);
export const hazardSourceEnum = pgEnum('hazard_source', ['kawasan', 'koreksi', 'impor']);
export const importOutcomeEnum = pgEnum('import_outcome', ['baru', 'berubah', 'sama', 'ditolak']);
export const correctionStatusEnum = pgEnum('correction_status', ['diajukan', 'diterima', 'ditolak']);
export const officerPositionEnum = pgEnum('officer_position', [
  'kasi_trantibumlinmas',
  'babinsa',
  'bhabinkamtibmas',
  'linmas',
  'relawan',
  'lainnya',
]);
export const employmentStatusEnum = pgEnum('employment_status', ['pns', 'tni', 'polri', 'satlinmas', 'kontrak', 'non_aparatur']);
export const postTypeEnum = pgEnum('post_type', ['posko', 'pos_lapangan']);
export const affectedStatusEnum = pgEnum('affected_status', ['meninggal', 'hilang', 'medis_darurat', 'medis_lanjut', 'selamat']);
