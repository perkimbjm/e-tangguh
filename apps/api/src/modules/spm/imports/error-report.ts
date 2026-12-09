import { IMPORT_ERROR_CODES, type RowError } from '@etangguh/shared';
import ExcelJS from 'exceljs';

/**
 * Daftar baris ditolak (`errors.xlsx`): nomor baris, nomor kolom, kode, pesan.
 * Sengaja TIDAK memuat nilai sel (NIK, KK, nama) agar berkas aman dibagikan.
 */
export async function buildErrorReport(rows: { rowNumber: number; errors: RowError[] }[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'e-Tangguh';
  const ws = wb.addWorksheet('Baris ditolak');
  ws.columns = [
    { header: 'Baris lembar kerja', key: 'row', width: 18 },
    { header: 'Kolom formulir', key: 'col', width: 15 },
    { header: 'Kode galat', key: 'code', width: 28 },
    { header: 'Pesan', key: 'msg', width: 70 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const r of rows) {
    for (const e of r.errors) {
      ws.addRow({ row: r.rowNumber, col: e.column || '-', code: e.code, msg: e.message || IMPORT_ERROR_CODES[e.code] });
    }
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
