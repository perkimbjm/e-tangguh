import { type FormDefinition, type HazardZoneDto, fromMask, HAZARDS } from '@etangguh/shared';
import ExcelJS from 'exceljs';

const DATA_ROWS = 1000;
const LISTS: Record<string, string> = {
  gender: '"L,P"',
  isPoor: '"miskin,tidak miskin"',
  hasSpecialNeeds: '"ya,tidak"',
};
const ID_KEYS = new Set(['nik', 'kk']);
const CHECK_KEYS = new Set(['isTrcKlb', 'isTrcPdb', 'isPpe', 'posko', 'posLapangan']);
const isCheck = (key: string) => key.startsWith('hz_') || key.startsWith('st_') || CHECK_KEYS.has(key);

/** `dataValidations.add(range, …)` ada di ExcelJS 4 tetapi tidak dideklarasikan pada tipe Worksheet. */
function validations(ws: ExcelJS.Worksheet): { add(range: string, v: ExcelJS.DataValidation): void } {
  return (ws as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations;
}

export interface TemplateRef {
  kelurahan: { name: string; kecamatan: string }[];
  zones: HazardZoneDto[];
}

/**
 * Templat kosong berkepala resmi (sel gabung + penomoran kolom), dengan validasi data:
 * daftar pilihan L/P, miskin/tidak miskin, ya/tidak, centang "v" untuk kolom bencana, dan
 * peringatan panjang 16 digit untuk NIK/KK (format teks agar digit tidak dibulatkan Excel).
 * Lembar "Rujukan" memuat nama kelurahan/kecamatan dan kawasan rawan (RT/RW) bila tersedia.
 */
export async function buildTemplate(form: FormDefinition, ref: TemplateRef): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'e-Tangguh';
  const ws = wb.addWorksheet(form.sheetName.slice(0, 31));
  for (const [addr, text] of Object.entries(form.cells)) ws.getCell(addr).value = text;
  for (const range of form.mergedRanges) ws.mergeCells(range);
  for (let r = 1; r <= form.headerLastRow; r++) {
    const row = ws.getRow(r);
    row.font = { bold: true };
    row.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
  }
  const first = form.headerLastRow + 1;
  const last = form.headerLastRow + DATA_ROWS;
  for (const col of form.columns) {
    const c = ws.getColumn(col.letter);
    c.width = col.key === 'address' ? 32 : ID_KEYS.has(col.key) ? 20 : isCheck(col.key) ? 9 : 16;
    if (!col.input) continue;
    const range = `${col.letter}${first}:${col.letter}${last}`;
    if (ID_KEYS.has(col.key)) {
      c.numFmt = '@';
      validations(ws).add(range, {
        type: 'textLength',
        operator: 'equal',
        formulae: [16],
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Periksa digit',
        error: 'NIK/KK harus 16 digit. Jika warga tidak memiliki NIK, tulis alasannya (tanpa angka).',
      });
    } else if (LISTS[col.key] || isCheck(col.key)) {
      validations(ws).add(range, {
        type: 'list',
        allowBlank: true,
        formulae: [LISTS[col.key] ?? '"v"'],
        showErrorMessage: true,
        errorStyle: 'warning',
        error: 'Gunakan pilihan pada daftar',
      });
    } else if (col.key === 'birthDate') {
      c.numFmt = 'dd/mm/yyyy';
    } else if (col.key === 'address') {
      ws.getCell(`${col.letter}${first}`).note = 'Tulis RT dan RW, mis.: "Jl. Contoh No. 1 RT 003 RW 002"';
    }
  }
  ws.views = [{ state: 'frozen', ySplit: form.headerLastRow }];
  addReferenceSheet(wb, ref);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function addReferenceSheet(wb: ExcelJS.Workbook, ref: TemplateRef): void {
  const ws = wb.addWorksheet('Rujukan');
  ws.addRow(['Kelurahan', 'Kecamatan']).font = { bold: true };
  for (const k of ref.kelurahan) ws.addRow([k.name, k.kecamatan]);
  ws.addRow([]);
  ws.addRow(['Kawasan rawan bencana (tahun anggaran terpilih)']).font = { bold: true };
  ws.addRow(['Kelurahan', 'RW', 'RT', 'Jenis bencana']).font = { bold: true };
  if (ref.zones.length === 0) ws.addRow(['(belum ada data kawasan atau tahun tidak dipilih)']);
  const names = new Map<string, string>(HAZARDS.map((h) => [h.code, h.name]));
  for (const z of ref.zones) {
    ws.addRow([z.kelurahanName, z.rw ?? 'semua', z.rt ?? 'semua', fromMask(z.hazardMask).map((c) => names.get(c)).join(', ')]);
  }
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 22;
  ws.getColumn(4).width = 60;
}
