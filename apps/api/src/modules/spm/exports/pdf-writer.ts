import { columnIndex } from '@etangguh/shared';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import {
  cellText,
  type ExportSheet,
  headerLayout,
  metaLines,
  type ReportMeta,
  splitAddress,
  titleText,
} from './export-types';

// pdfmake sisi server: pencetak + huruf Roboto bawaan paket (tanpa unduhan jaringan).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PdfPrinter = require('pdfmake/src/printer') as new (fonts: unknown) => {
  createPdfKitDocument(doc: TDocumentDefinitions): NodeJS.ReadableStream & { end(): void };
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const vfs = require('pdfmake/build/vfs_fonts') as Record<string, string>;

const font = (f: string) => Buffer.from(vfs[f]!, 'base64');
const printer = new PdfPrinter({
  Roboto: {
    normal: font('Roboto-Regular.ttf'),
    bold: font('Roboto-Medium.ttf'),
    italics: font('Roboto-Italic.ttf'),
    bolditalics: font('Roboto-MediumItalic.ttf'),
  },
});

/** Kepala tabel bertingkat dari sel dan sel gabung rujukan → baris pdfmake dengan rowSpan/colSpan. */
export function headerBody(sheet: ExportSheet): TableCell[][] {
  const { form } = sheet;
  const { tableTop } = headerLayout(form);
  const ncol = form.columns.length;
  const nrow = form.headerLastRow - tableTop + 1;
  const grid: TableCell[][] = Array.from({ length: nrow }, (_, r) =>
    Array.from({ length: ncol }, (_, c) => {
      const addr = `${form.columns[c]!.letter}${r + tableTop}`;
      return { text: form.cells[addr] ?? '', bold: true, alignment: 'center' as const };
    }),
  );
  for (const range of form.mergedRanges) {
    const [a, b] = range.split(':') as [string, string];
    const s = splitAddress(a);
    const e = splitAddress(b);
    if (s.row < tableTop) continue;
    // Kolom rujukan bisa melompati huruf (mis. 5.A.5 tanpa kolom V): petakan huruf → indeks kolom.
    const inRange = form.columns.flatMap((col, i) => {
      const x = columnIndex(col.letter);
      return x >= columnIndex(s.col) && x <= columnIndex(e.col) ? [i] : [];
    });
    if (inRange.length === 0) continue;
    const c0 = inRange[0]!;
    const c1 = inRange[inRange.length - 1]!;
    const r0 = s.row - tableTop;
    const r1 = e.row - tableTop;
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) if (r !== r0 || c !== c0) grid[r]![c] = {};
    Object.assign(grid[r0]![c0] as object, { colSpan: c1 - c0 + 1, rowSpan: r1 - r0 + 1 });
  }
  return grid;
}

const PAGE_CONTENT_WIDTH = 842 - 40;
const CELL_PADDING = 9; // 2 × 4 pt padding + garis

/** Bobot lebar kolom: kolom identitas/alamat lebih lebar, centang dan angka sempit. */
function weight(key: string): number {
  if (key === 'address') return 3;
  if (key === 'nik' || key === 'kk') return 2.5;
  if (
    [
      'headName',
      'memberName',
      'kelurahan',
      'kecamatan',
      'jenis',
      'birthPlace',
      'specialNeeds',
    ].includes(key) ||
    key.endsWith('_jenis')
  )
    return 2;
  if (key.startsWith('hz_') || key === 'no' || key === 'gender') return 1;
  return 1.3;
}

/** Lebar eksplisit (pt) agar tabel lebar tetap muat satu halaman lanskap. */
export function columnWidths(sheet: ExportSheet): number[] {
  const w = sheet.form.columns.map((c) => weight(c.key));
  const total = w.reduce((a, b) => a + b, 0);
  const content = PAGE_CONTENT_WIDTH - CELL_PADDING * w.length;
  return w.map((x) => Math.floor((content * x) / total));
}

/** Roboto tidak memuat glyph ✓; PDF memakai "√" (U+221A) yang tersedia. */
const pdfText = (v: ExportSheet['rows'][number][number]) =>
  v === true ? '\u221A' : String(cellText(v));

export function pdfDefinition(sheets: ExportSheet[], meta: ReportMeta): TDocumentDefinitions {
  const content: Content[] = [];
  sheets.forEach((sheet, i) => {
    const ncol = sheet.form.columns.length;
    const header = headerBody(sheet);
    const body = sheet.rows.map((r) =>
      Array.from({ length: ncol }, (_, c) => ({ text: pdfText(r[c] ?? null) })),
    );
    content.push(
      {
        text: titleText(sheet.form, sheet.titleSuffix),
        bold: true,
        fontSize: 10,
        margin: [0, 0, 0, 4],
        ...(i > 0 ? { pageBreak: 'before' as const } : {}),
      },
      ...metaLines(meta).map((t) => ({ text: t, fontSize: 8 })),
      {
        margin: [0, 6, 0, 0],
        fontSize: ncol > 16 ? 5 : 6.5,
        table: {
          headerRows: header.length,
          widths: columnWidths(sheet),
          body: [...header, ...body],
        },
      },
      ...sheet.notes.map((n) => ({
        text: `Catatan: ${n}`,
        fontSize: 7,
        margin: [0, 4, 0, 0] as [number, number, number, number],
      })),
    );
  });
  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [20, 20, 20, 24],
    defaultStyle: { font: 'Roboto' },
    info: { title: 'Formulir SPM sub-urusan bencana', creator: 'e-Tangguh' },
    footer: (page, pages) => ({
      text: `Halaman ${page} dari ${pages}`,
      alignment: 'right',
      fontSize: 7,
      margin: [0, 4, 20, 0],
    }),
    content,
  };
}

export function writePdf(sheets: ExportSheet[], meta: ReportMeta): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = printer.createPdfKitDocument(pdfDefinition(sheets, meta));
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}
