/** Peran pengguna aplikasi. Urutan tidak bermakna hierarki. */
export const ROLES = [
  'relawan',
  'pengurus',
  'pendata_kelurahan',
  'operator_bpbd',
  'admin_bpbd',
  'super_admin',
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  relawan: 'Relawan',
  pengurus: 'Pengurus organisasi',
  pendata_kelurahan: 'Pendata kelurahan',
  operator_bpbd: 'Operator BPBD',
  admin_bpbd: 'Admin BPBD',
  super_admin: 'Super admin',
};

/** Peran BPBD yang boleh membuka daftar perorangan SPM. */
export const BPBD_ROLES: readonly Role[] = ['operator_bpbd', 'admin_bpbd', 'super_admin'];
