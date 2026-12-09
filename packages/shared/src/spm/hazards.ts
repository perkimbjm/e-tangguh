/**
 * Jenis bencana pada formulir SPM 5.A dan utilitas bitmask.
 * Bit mengikuti urutan kolom formulir; data rujukan berversi tetap disimpan di tabel
 * `hazard_types` (Prinsip VII), konstanta ini adalah cermin untuk validasi dan tampilan.
 */
export const HAZARDS = [
  { code: 'gempa', name: 'Gempa bumi', bit: 0 },
  { code: 'tsunami', name: 'Tsunami', bit: 1 },
  { code: 'banjir', name: 'Banjir', bit: 2 },
  { code: 'longsor', name: 'Tanah longsor', bit: 3 },
  { code: 'gunung_api', name: 'Letusan gunung api', bit: 4 },
  { code: 'gelombang_ekstrim', name: 'Gelombang ekstrim dan abrasi', bit: 5 },
  { code: 'angin_topan', name: 'Cuaca ekstrim / angin topan', bit: 6 },
  { code: 'kekeringan', name: 'Kekeringan', bit: 7 },
  { code: 'karhutla', name: 'Kebakaran hutan dan lahan', bit: 8 },
  { code: 'epidemi', name: 'Epidemi dan wabah penyakit', bit: 9 },
] as const;

export type HazardCode = (typeof HAZARDS)[number]['code'];

export const HAZARD_CODES = HAZARDS.map((h) => h.code) as unknown as readonly [
  HazardCode,
  ...HazardCode[],
];

export const MAX_HAZARD_MASK = (1 << HAZARDS.length) - 1;

const byCode = new Map<string, (typeof HAZARDS)[number]>(HAZARDS.map((h) => [h.code, h]));

export function isHazardCode(value: string): value is HazardCode {
  return byCode.has(value);
}

/** Mengubah daftar kode menjadi bitmask. Kode tidak dikenal menghasilkan galat. */
export function toMask(codes: readonly string[]): number {
  let mask = 0;
  for (const code of codes) {
    const h = byCode.get(code);
    if (!h) throw new Error(`Jenis bencana tidak dikenal: ${code}`);
    mask |= 1 << h.bit;
  }
  return mask;
}

/** Mengubah bitmask menjadi daftar kode dalam urutan formulir. */
export function fromMask(mask: number): HazardCode[] {
  if (!Number.isInteger(mask) || mask < 0 || mask > MAX_HAZARD_MASK) {
    throw new Error(`Bitmask jenis bencana tidak sah: ${mask}`);
  }
  return HAZARDS.filter((h) => (mask & (1 << h.bit)) !== 0).map((h) => h.code);
}

/** Label variasi kerawanan, mis. "Banjir, Angin topan". Mask 0 = "-". */
export function variationLabel(mask: number): string {
  const codes = fromMask(mask);
  if (codes.length === 0) return '-';
  return codes.map((c) => byCode.get(c)!.name).join(', ');
}
