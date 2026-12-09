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
