import { columnIndex } from '@etangguh/shared';
import ExcelJS from 'exceljs';
import {
  cellText,
  type ExportSheet,
  headerLayout,
  META_ROWS,
  metaLines,
  type ReportMeta,
  splitAddress,
  titleText,
} from './export-types';

const THIN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};

function shiftRange(range: string, shift: number): string {
  return range
    .split(':')
    .map((a) => {
      const { col, row } = splitAddress(a);
      return `${col}${row + shift}`;
    })
    .join(':');
}

/** Menambahkan satu lembar formulir ke buku kerja sesuai `FormDefinition` (kepala resmi). */
export function addFormSheet(
  wb: ExcelJS.Workbook,
  sheet: ExportSheet,
  meta: ReportMeta,
): ExcelJS.Worksheet {
  const { form } = sheet;
  const ws = wb.addWorksheet((sheet.sheetName ?? form.sheetName).slice(0, 31));
  const ncol = form.columns.length;
  const lastCol = form.columns[ncol - 1]!.letter;
  const { titled, shift, firstDataRow } = headerLayout(form);

  ws.getCell('A1').value = titleText(form, sheet.titleSuffix);
  ws.getCell('A1').font = { bold: true, size: 12 };
  if (!titled) ws.mergeCells(`A1:${lastCol}1`);
  metaLines(meta).forEach((t, i) => {
    ws.getCell(`A${2 + i}`).value = t;
    ws.getCell(`A${2 + i}`).font = { bold: true };
  });

  for (const [addr, text] of Object.entries(form.cells)) {
    const { col, row } = splitAddress(addr);
    if (titled && row === 1) continue;
    ws.getCell(`${col}${row + shift}`).value = text;
  }
  for (const range of form.mergedRanges) {
    const isTitle = titled && splitAddress(range.split(':')[0]!).row === 1;
    ws.mergeCells(isTitle ? range : shiftRange(range, shift));
  }
  for (let r = 1 + META_ROWS + 1; r < firstDataRow; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= columnIndex(lastCol); c++) {
      const cell = row.getCell(c);
      cell.font = { bold: true };
      cell.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
      cell.border = THIN;
    }
  }

  sheet.rows.forEach((values, i) => {
    const row = ws.getRow(firstDataRow + i);
    for (let c = 0; c < ncol; c++) {
      // Tulis menurut huruf kolom rujukan (kolom dapat melompati huruf, mis. 5.A.5 tanpa kolom V).
      const cell = row.getCell(form.columns[c]!.letter);
      const v = values[c] ?? null;
      cell.value = cellText(v);
      cell.border = THIN;
      if (v === true) cell.alignment = { horizontal: 'center' };
      if (typeof v === 'string' && /^\d{16}$/.test(v)) cell.numFmt = '@';
    }
  });
  let r = firstDataRow + sheet.rows.length + 1;
  for (const note of sheet.notes) ws.getCell(`A${r++}`).value = `Catatan: ${note}`;

  form.columns.forEach((c) => {
    ws.getColumn(c.letter).width =
      c.key === 'address'
        ? 32
        : ['nik', 'kk'].includes(c.key)
          ? 20
          : c.key.startsWith('hz_') || c.key.startsWith('st_')
            ? 9
            : 16;
  });
  ws.views = [{ state: 'frozen', ySplit: firstDataRow - 1 }];
  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  };
  return ws;
}

export async function writeXlsx(sheets: ExportSheet[], meta: ReportMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'e-Tangguh';
  for (const s of sheets) addFormSheet(wb, s, meta);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
