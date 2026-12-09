/**
 * Kategori status darurat Form 5.A.12 kolom 7-9: tidak dikeluarkan (null), dikeluarkan ≤ 24 jam
 * setelah laporan diterima, atau lebih dari 24 jam.
 */
export const EMERGENCY_STATUSES = ['tidak_dikeluarkan', 'kurang_24_jam', 'lebih_24_jam'] as const;
export type EmergencyStatus = (typeof EMERGENCY_STATUSES)[number];

export const EMERGENCY_LABEL: Record<EmergencyStatus, string> = {
  tidak_dikeluarkan: 'Tidak dikeluarkan',
  kurang_24_jam: 'Dikeluarkan < 24 jam',
  lebih_24_jam: 'Dikeluarkan > 24 jam',
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function emergencyStatus(reportedAt: string | Date, declaredAt: string | Date | null | undefined): EmergencyStatus {
  if (declaredAt === null || declaredAt === undefined) return 'tidak_dikeluarkan';
  const diff = new Date(declaredAt).getTime() - new Date(reportedAt).getTime();
  return diff <= DAY_MS ? 'kurang_24_jam' : 'lebih_24_jam';
}
