import {
  COORDINATE_HEADERS,
  type CellValue,
  type FormDefinition,
  LAT_COLUMN_KEY,
  LON_COLUMN_KEY,
  type RawRow,
  columnIndex,
} from '@etangguh/shared';
import { HttpException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { Errors } from '../../../common/errors/api-exception';

export const MAX_IMPORT_ROWS = 20_000;

export interface SheetRow {
  rowNumber: number;
  raw: RawRow;
}

export interface SheetData {
  rows: SheetRow[];
  /** Tahun anggaran yang tertulis di atas kepala tabel, bila ada. */
  writtenYear: number | null;
  /** Berkas memuat kolom tambahan LINTANG/BUJUR (hanya dibaca untuk Form 5.A.1). */
  hasCoordinates: boolean;
}

/** Nilai sel ExcelJS → nilai sederhana. Tanggal menjadi 'YYYY-MM-DD' agar aman disimpan JSON. */
export function toCellValue(v: ExcelJS.CellValue): CellValue {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return toCellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ('text' in v) return String((v as ExcelJS.CellHyperlinkValue).text);
    if ('error' in v) return null;
  }
  return null;
}

function rowValues(row: ExcelJS.Row): Map<number, CellValue> {
  const out = new Map<number, CellValue>();
  row.eachCell({ includeEmpty: false }, (cell, col) => {
    const v = toCellValue(cell.value);
    if (v !== null && v !== '') out.set(col, v);
  });
  return out;
}

/** Kolom yang wajib cocok pada baris penomoran (kolom tanpa nomor pada templat dilewati). */
function expectedNumbering(form: FormDefinition): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of form.columns) {
    if (form.cells[`${c.letter}${form.headerLastRow}`] !== undefined) m.set(columnIndex(c.letter), c.number);
  }
  return m;
}

function isNumberingRow(vals: Map<number, CellValue>): boolean {
  return [1, 2, 3, 4].every((i) => String(vals.get(i) ?? '').trim() === String(i));
}

/**
 * Membaca satu lembar kerja secara beraliran. Baris kepala ditemukan dari baris penomoran kolom
 * ("1, 2, 3, …"). Susunan kolom yang tidak cocok menolak seluruh berkas; kolom di luar formulir
 * diabaikan, kecuali kolom berkepala LINTANG dan BUJUR pada Form 5.A.1 (nilai disimpan pada nomor
 * kolom lembar kerjanya, dengan penanda LAT_COLUMN_KEY/LON_COLUMN_KEY). Tidak ada nilai sel yang
 * dimasukkan ke pesan galat.
 */
export async function readSheet(buffer: Buffer, form: FormDefinition, sheetName?: string): Promise<SheetData> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(buffer), {
    sharedStrings: 'cache',
    styles: 'cache',
    hyperlinks: 'ignore',
    worksheets: 'emit',
    entries: 'emit',
  });
  const expected = expectedNumbering(form);
  // Kunci data mentah = NOMOR kolom formulir, bukan indeks huruf Excel (5.A.5 melompati kolom V).
  const byLetter = new Map(form.columns.map((c) => [columnIndex(c.letter), c.number]));
  let sheetIndex = 0;
  let found = false;
  let writtenYear: number | null = null;
  const rows: SheetRow[] = [];
  const coordCols: { lat?: number; lon?: number } = {};
  const readsCoordinates = form.formCode === '5.A.1';

  try {
    for await (const ws of reader) {
      const worksheet = ws as unknown as ExcelJS.Worksheet & { name: string };
      sheetIndex++;
      const wanted = sheetName ? worksheet.name === sheetName : sheetIndex === 1;
      if (!wanted) {
        for await (const _ of worksheet as unknown as AsyncIterable<ExcelJS.Row>) void _;
        continue;
      }
      found = true;
      let headerRow: number | null = null;
      for await (const row of worksheet as unknown as AsyncIterable<ExcelJS.Row>) {
        const vals = rowValues(row);
        if (headerRow === null && readsCoordinates) {
          for (const [col, v] of vals) {
            if (byLetter.has(col)) continue;
            const t = String(v).trim().toUpperCase();
            if (t === COORDINATE_HEADERS.lat) coordCols.lat = col;
            if (t === COORDINATE_HEADERS.lon) coordCols.lon = col;
          }
        }
        if (headerRow === null) {
          if (isNumberingRow(vals)) {
            const bad: string[] = [];
            for (const [col, num] of expected) {
              if (String(vals.get(col) ?? '').trim() !== String(num)) bad.push(`kolom ${num}`);
            }
            if (bad.length) {
              throw Errors.validation(
                { file: `Susunan kolom tidak sesuai Form ${form.formCode}: ${bad.join(', ')} tidak dikenali` },
                'Susunan kolom tidak sesuai formulir resmi',
              );
            }
            headerRow = row.number;
          } else {
            for (const v of vals.values()) {
              const m = /TAHUN\s+ANGGARAN\s*:?\s*(\d{4})/i.exec(String(v));
              if (m) writtenYear = Number(m[1]);
            }
          }
          continue;
        }
        const raw: RawRow = {};
        let hasValue = false;
        for (const [col, v] of vals) {
          const num = byLetter.get(col);
          if (num === undefined) continue;
          raw[num] = v;
          // Kolom 1 (nomor urut) saja tidak dihitung sebagai baris berisi.
          if (num > 1) hasValue = true;
        }
        if (!hasValue) continue;
        if (coordCols.lat !== undefined && coordCols.lon !== undefined) {
          raw[LAT_COLUMN_KEY] = coordCols.lat;
          raw[LON_COLUMN_KEY] = coordCols.lon;
          raw[coordCols.lat] = vals.get(coordCols.lat) ?? null;
          raw[coordCols.lon] = vals.get(coordCols.lon) ?? null;
        }
        rows.push({ rowNumber: row.number, raw });
        if (rows.length > MAX_IMPORT_ROWS) {
          throw Errors.validation({ file: `Berkas melebihi ${MAX_IMPORT_ROWS} baris data` });
        }
      }
      if (headerRow === null) {
        throw Errors.validation({ file: 'Baris penomoran kolom (1, 2, 3, …) tidak ditemukan' }, 'Kepala formulir tidak dikenali');
      }
    }
  } catch (err) {
    if (err instanceof HttpException) throw err;
    throw Errors.validation({ file: 'Berkas tidak dapat dibaca sebagai .xlsx' });
  }
  if (!found) throw Errors.validation({ sheetName: 'Lembar kerja tidak ditemukan' });
  return { rows, writtenYear, hasCoordinates: coordCols.lat !== undefined && coordCols.lon !== undefined };
}
