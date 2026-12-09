/** Kolom formulir resmi. `key` = bidang sumber; `input` = diisi pendata (bukan turunan). */
export interface FormColumn {
  number: number;
  letter: string;
  key: string;
  input: boolean;
}

/**
 * Definisi formulir SPM: kepala bertingkat, sel gabung, dan penomoran kolom persis seperti
 * templat resmi BPBD TA 2026 (specs/002-spm-data-dasar/reference/form-headers/).
 * Tata letak (`sheetName`, `headerLastRow`, `cells`, `mergedRanges`, `columns`) bersama `version`
 * dan `regulationRef` didaftarkan di `registry.ts`; tidak ada tabel basis data (Prinsip VII).
 */
export interface FormDefinition {
  formCode: string;
  version: number;
  regulationRef: string;
  effectiveFrom: string;
  title: string;
  sheetName: string;
  /** Baris terakhir kepala = baris penomoran kolom. */
  headerLastRow: number;
  cells: Record<string, string>;
  mergedRanges: string[];
  columns: FormColumn[];
}

export const REGULATION_REF =
  'Permendagri No. 101 Tahun 2018; templat SPM BPBD Kota Banjarmasin TA 2026';

export function columnLetter(n: number): string {
  let s = '';
  let x = n;
  while (x > 0) {
    const r = (x - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

export function columnIndex(letter: string): number {
  return [...letter.toUpperCase()].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0);
}
