import { FORM_DEFINITIONS } from '@etangguh/shared';
import ExcelJS from 'exceljs';

/**
 * Pembangkit Form 5.A.2 (kerawanan tempat tinggal) SINTETIS untuk uji impor. Baris merujuk warga
 * yang sudah dibangkitkan `buildResidentSheet` lewat NIK sintetis berawalan "99".
 */
export interface HazardSheetRow {
  nik: string;
  name: string;
  /** Bit jenis bencana yang dicentang (0 = gempa bumi … 9; lihat HAZARDS). Kosong = tanpa centang. */
  hazardBits: number[];
  gender?: 'L' | 'P';
}

export interface HazardSheetOptions {
  rows: HazardSheetRow[];
  kelurahan: string;
  kecamatan: string;
  year?: number;
}

export async function buildHazardSheet(o: HazardSheetOptions): Promise<Buffer> {
  const form = FORM_DEFINITIONS['5.A.2']!;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(form.sheetName.slice(0, 31));
  for (const [addr, text] of Object.entries(form.cells)) ws.getCell(addr).value = text;
  for (const range of form.mergedRanges) ws.mergeCells(range);
  if (o.year) ws.getCell('A1').value = `${form.cells.A1} TAHUN ANGGARAN ${o.year}`;
  o.rows.forEach((h, i) => {
    const values: (string | number)[] = [i + 1, h.name, '', h.nik, '', h.gender ?? 'L', o.kelurahan, o.kecamatan];
    for (let bit = 0; bit < 10; bit++) values.push(h.hazardBits.includes(bit) ? 'v' : '');
    const r = ws.getRow(form.headerLastRow + 1 + i);
    r.values = values;
    r.getCell(4).numFmt = '@';
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
