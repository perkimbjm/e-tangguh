import { form5A3, form5A4, form5A6, type FormDefinition, type RecapTable } from '@etangguh/shared';
import type { CellOut, ExportSheet } from '../export-types';

/** Lembar rekap dari tabel rekap: susunan kolom sama dengan definisi formulir (kunci kolom). */
export function recapSheet(table: RecapTable): ExportSheet {
  let form: FormDefinition;
  if (table.formCode === '5.A.3') {
    form = form5A3(table.columns.filter((c) => c.key.endsWith('_jenis')).length);
  } else {
    form = table.formCode === '5.A.4' ? form5A4 : form5A6;
  }
  const rows: CellOut[][] = table.rows.map((row) =>
    form.columns.map((col) => {
      if (row.labels[col.key] !== undefined) return row.labels[col.key]!;
      const cell = row.cells[col.key];
      return cell ? cell.value : null;
    }),
  );
  // 5.A.4 kolom 14 (keterangan) berisi "Relawan: n orang" bila tersedia.
  if (table.formCode === '5.A.4') {
    const idx = form.columns.findIndex((c) => c.key === 'relawan');
    rows.forEach((r) => {
      if (typeof r[idx] === 'number') r[idx] = `Relawan: ${r[idx]} orang`;
    });
  }
  return { form, rows, notes: table.notes };
}
