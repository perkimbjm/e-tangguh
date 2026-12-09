import { type FormDefinition, hasTitleRow } from '@etangguh/shared';

/** Nilai sel ekspor: `true` = tanda centang, `false`/null = kosong. */
export type CellOut = string | number | boolean | null;

export interface ExportSheet {
  form: FormDefinition;
  rows: CellOut[][];
  /** Catatan di bawah tabel (mis. kolom yang belum dapat dihitung). */
  notes: string[];
  /** Tambahan judul, mis. nama kejadian untuk formulir per kejadian. */
  titleSuffix?: string;
  /** Nama lembar kerja pengganti (unik dalam satu buku kerja). */
  sheetName?: string;
}

export interface ReportMeta {
  provinsi: string;
  kabupatenKota: string;
  year: number;
}

export const CHECK_MARK = '✓';
export const META_ROWS = 3;

/**
 * Tata letak kepala laporan: baris 1 judul, baris 2-4 PROVINSI/KABUPATEN-KOTA/TAHUN ANGGARAN,
 * lalu kepala tabel rujukan digeser `shift` baris. Bila rujukan memuat judul di A1, judul itu
 * tetap di A1 (beserta sel gabungnya) dan hanya baris tabel yang digeser.
 */
export function headerLayout(form: FormDefinition): {
  titled: boolean;
  tableTop: number;
  shift: number;
  firstDataRow: number;
} {
  const titled = hasTitleRow(form);
  const tableTop = titled ? 2 : 1;
  const shift = 1 + META_ROWS + 1 - tableTop;
  return { titled, tableTop, shift, firstDataRow: form.headerLastRow + shift + 1 };
}

export function titleText(form: FormDefinition, suffix?: string): string {
  const base = hasTitleRow(form) ? form.cells.A1! : `FORM ${form.formCode} ${form.title}`;
  return suffix ? `${base} — ${suffix}` : base;
}

export function metaLines(meta: ReportMeta): string[] {
  return [
    `PROVINSI : ${meta.provinsi}`,
    `KABUPATEN/KOTA : ${meta.kabupatenKota}`,
    `TAHUN ANGGARAN : ${meta.year}`,
  ];
}

const ADDR = /^([A-Z]+)(\d+)$/;

export function splitAddress(addr: string): { col: string; row: number } {
  const m = ADDR.exec(addr);
  if (!m) throw new Error(`Alamat sel tidak sah: ${addr}`);
  return { col: m[1]!, row: Number(m[2]) };
}

export function cellText(v: CellOut): string | number {
  if (v === true) return CHECK_MARK;
  if (v === false || v === null) return '';
  return v;
}
