/** Kelompok umur pada Form 5.A.1/5.A.2. */
export const AGE_GROUPS = ['balita', 'anak', 'dewasa', 'lansia'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

/**
 * Batas kelompok umur (tahun penuh). Bawaan: balita < 5, anak 5-<18, lansia >= 60.
 * Disimpan per tahun anggaran di `fiscal_years.age_bands`.
 */
export interface AgeBands {
  /** umur < childFrom → balita */
  childFrom: number;
  /** umur < adultFrom → anak */
  adultFrom: number;
  /** umur >= elderlyFrom → lansia */
  elderlyFrom: number;
}

export const DEFAULT_AGE_BANDS: AgeBands = { childFrom: 5, adultFrom: 18, elderlyFrom: 60 };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(d: string | Date): [number, number, number] {
  if (d instanceof Date) return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
  const m = ISO_DATE.exec(d);
  if (!m) throw new Error(`Tanggal tidak sah: ${d}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Umur dalam tahun penuh pada tanggal acuan. Ulang tahun 29 Februari dihitung 1 Maret. */
export function ageInYears(birthDate: string | Date, referenceDate: string | Date): number {
  const [by, bm, bd] = parts(birthDate);
  const [ry, rm, rd] = parts(referenceDate);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) age -= 1;
  return age;
}

export function validateAgeBands(b: AgeBands): string | null {
  const ok =
    Number.isInteger(b.childFrom) &&
    Number.isInteger(b.adultFrom) &&
    Number.isInteger(b.elderlyFrom) &&
    b.childFrom > 0 &&
    b.childFrom < b.adultFrom &&
    b.adultFrom < b.elderlyFrom &&
    b.elderlyFrom <= 120;
  return ok ? null : 'Batas kelompok umur harus bilangan bulat naik: balita < anak < lansia';
}

/**
 * Kelompok umur pada tanggal acuan. Tanggal lahir setelah tanggal acuan ditolak.
 */
export function ageGroup(
  birthDate: string | Date,
  referenceDate: string | Date,
  bands: AgeBands = DEFAULT_AGE_BANDS,
): AgeGroup {
  const age = ageInYears(birthDate, referenceDate);
  if (age < 0) throw new Error('Tanggal lahir setelah tanggal acuan');
  if (age < bands.childFrom) return 'balita';
  if (age < bands.adultFrom) return 'anak';
  if (age >= bands.elderlyFrom) return 'lansia';
  return 'dewasa';
}
