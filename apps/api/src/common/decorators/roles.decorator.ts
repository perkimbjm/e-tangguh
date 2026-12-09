import type { Role } from '@etangguh/shared';
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'etg:roles';
export const PUBLIC_KEY = 'etg:public';

/** Peran yang boleh mengakses rute. Rute tanpa `@Roles` atau `@Public` ditolak (403). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Rute publik tanpa sesi. Pakai sesedikit mungkin. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** Semua peran yang memiliki sesi sah. */
export const ANY_SIGNED_IN: Role[] = [
  'relawan',
  'pengurus',
  'pendata_kelurahan',
  'operator_bpbd',
  'admin_bpbd',
  'super_admin',
];
