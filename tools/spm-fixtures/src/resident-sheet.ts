import { FORM_DEFINITIONS } from '@etangguh/shared';
import ExcelJS from 'exceljs';

/**
 * Pembangkit Form 5.A.1 SINTETIS. Seluruh NIK/KK berawalan "99" (kode wilayah yang tidak
 * dipakai daerah mana pun) dan nama dibangkitkan dari daftar kata; tidak ada data warga nyata.
 */
export interface ResidentSheetOptions {
  rows: number;
  /** Banyak baris yang sengaja dibuat salah (disebar merata). */
  errors?: number;
  kelurahan: string;
  kecamatan: string;
  year?: number;
  /** Benih acak agar hasil dapat diulang. */
  seed?: number;
  rt?: string;
  rw?: string;
  /** Awalan 4 digit sesudah "99" agar NIK unik antar-berkas (default "0001"). */
  nikBlock?: string;
  /**
   * Kolom tambahan opsional LINTANG/BUJUR (kolom P dan Q). Fungsi mengembalikan nilai sel per
   * baris (angka atau teks), atau null untuk mengosongkan keduanya.
   */
  coordinates?: (i: number) => [number | string, number | string] | null;
}

const FIRST = ['Ahmad', 'Siti', 'Budi', 'Rina', 'Dedi', 'Nur', 'Agus', 'Wati', 'Rudi', 'Lina', 'Hadi', 'Sari'];
const LAST = ['Sintetis', 'Contoh', 'Uji', 'Percobaan', 'Simulasi', 'Rekaan'];
const ERROR_KINDS = ['nik', 'gender', 'date', 'poor', 'rtrw'] as const;

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function syntheticNik(block: string, n: number): string {
  return `99${block.padStart(4, '0').slice(0, 4)}${String(n).padStart(10, '0')}`;
}

export async function buildResidentSheet(o: ResidentSheetOptions): Promise<Buffer> {
  const form = FORM_DEFINITIONS['5.A.1']!;
  const rand = rng(o.seed ?? 42);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(form.sheetName.slice(0, 31));
  for (const [addr, text] of Object.entries(form.cells)) ws.getCell(addr).value = text;
  for (const range of form.mergedRanges) ws.mergeCells(range);
  if (o.year) ws.getCell('A1').value = `${form.cells.A1} TAHUN ANGGARAN ${o.year}`;
  if (o.coordinates) {
    ws.getCell('P2').value = 'LINTANG';
    ws.getCell('Q2').value = 'BUJUR';
  }

  const errorEvery = o.errors ? Math.floor(o.rows / o.errors) : 0;
  let errorsLeft = o.errors ?? 0;
  const block = o.nikBlock ?? '0001';
  for (let i = 0; i < o.rows; i++) {
    const isHead = i % 4 === 0;
    const name = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]} ${i + 1}`;
    const kk = syntheticNik(block, 5_000_000 + Math.floor(i / 4));
    const year = 1950 + Math.floor(rand() * 70);
    const month = 1 + Math.floor(rand() * 12);
    const day = 1 + Math.floor(rand() * 28);
    const row: (string | number)[] = [
      i + 1,
      isHead ? name : '',
      isHead ? '' : name,
      syntheticNik(block, i + 1),
      kk,
      rand() < 0.5 ? 'L' : 'P',
      'Banjarmasin',
      `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
      `Jl. Sintetis No. ${i + 1} RT ${o.rt ?? '001'} RW ${o.rw ?? '001'}`,
      o.kelurahan,
      o.kecamatan,
      rand() < 0.3 ? 'miskin' : 'tidak miskin',
      'tidak',
      '',
    ];
    if (errorEvery && errorsLeft > 0 && i % errorEvery === errorEvery - 1) {
      errorsLeft--;
      const kind = ERROR_KINDS[errorsLeft % ERROR_KINDS.length];
      if (kind === 'nik') row[3] = String(row[3]).slice(0, 15);
      if (kind === 'gender') row[5] = 'X';
      if (kind === 'date') row[7] = '31/12/2999';
      if (kind === 'poor') row[11] = 'sedang';
      if (kind === 'rtrw') row[8] = `Jl. Sintetis No. ${i + 1}`;
    }
    const coords = o.coordinates?.(i);
    if (coords) row.push('', coords[0], coords[1]);
    const r = ws.getRow(form.headerLastRow + 1 + i);
    r.values = row;
    r.getCell(4).numFmt = '@';
    r.getCell(5).numFmt = '@';
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
