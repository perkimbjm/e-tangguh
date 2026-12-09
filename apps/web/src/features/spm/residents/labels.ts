import { type AgeGroup, HAZARDS, fromMask } from '@etangguh/shared';

export const APPROVAL_LABEL = { menunggu: 'Menunggu persetujuan', disetujui: 'Disetujui', dikembalikan: 'Dikembalikan' } as const;
export const AGE_LABEL: Record<AgeGroup, string> = { balita: 'Balita', anak: 'Anak', dewasa: 'Dewasa', lansia: 'Lansia' };
const HAZARD_NAME = new Map<string, string>(HAZARDS.map((h) => [h.code, h.name]));

export function hazardNames(mask: number): string {
  return fromMask(mask)
    .map((c) => HAZARD_NAME.get(c) ?? c)
    .join(', ');
}

/** Tanggal hari ini menurut WITA (Asia/Makassar), format YYYY-MM-DD. */
export function todayWita(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
}
