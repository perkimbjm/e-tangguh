import { HAZARDS } from '../hazards';
import { rowKeys } from './rows';
import type { CellDefinition, RecapContext, RecapLayout, RecapLayoutColumn, RecapLayoutRow } from './types';

const OFFICER_COLS = [
  ['trc_pdb', 6, 'Petugas TRC PDB'],
  ['trc_klb', 7, 'Petugas TRC KLB'],
  ['ppe', 8, 'Petugas PPE'],
  ['operasi', 9, 'Petugas operasi'],
] as const;

/**
 * Form 5.A.6: baris = sepuluh jenis bencana. Kolom 11 (total wajib latih) mengikuti rumus pada
 * kepala kolom formulir: kolom 4 (KK) + kolom 10 (jumlah petugas). Keterangan pada berkas kerja
 * bergeser satu kolom; dicatat untuk dikonfirmasi BPBD.
 */
export function recap5A6(_ctx: RecapContext): RecapLayout {
  const columns: RecapLayoutColumn[] = [
    { key: 'no', number: 1, header: 'No.', kind: 'label' },
    { key: 'jenis', number: 2, header: 'Jenis bencana', kind: 'label' },
    { key: 'jiwa', number: 3, header: 'Jiwa', kind: 'count' },
    { key: 'kk', number: 4, header: 'KK', kind: 'count' },
    { key: 'desa', number: 5, header: 'Desa/kelurahan', kind: 'count' },
    ...OFFICER_COLS.map(([key, number, header]) => ({ key, number, header, kind: 'count' as const })),
    { key: 'petugas', number: 10, header: 'Jumlah petugas', kind: 'count' },
    { key: 'wajib_latih', number: 11, header: 'Total wajib latih (4 + 10)', kind: 'count' },
  ];
  const rows: RecapLayoutRow[] = [];
  const cells: CellDefinition[] = [];
  for (const h of HAZARDS) {
    const rowKey = rowKeys.hazard(h.code);
    rows.push({ key: rowKey, kind: 'hazard', labels: { no: String(h.bit + 1), jenis: h.name } });
    const p = { hazardBit: h.bit };
    const add = (colKey: string, c: Omit<CellDefinition, 'formCode' | 'rowKey' | 'colKey'>) =>
      cells.push({ formCode: '5.A.6', rowKey, colKey, ...c });
    add('jiwa', { source: 'resident', measure: 'jiwa', predicate: p });
    add('kk', { source: 'resident', measure: 'kk', predicate: p });
    add('desa', { source: 'hazard_zone', measure: 'kelurahan', predicate: p });
    for (const [key] of OFFICER_COLS) add(key, { source: 'officer', measure: 'petugas', predicate: { ...p, officerTag: `role:${key}` } });
    add('petugas', { source: 'officer', measure: 'petugas', predicate: { ...p, officerTag: 'role:any' } });
  }
  return {
    formCode: '5.A.6',
    columns,
    rows,
    cells,
    sums: [{ colKey: 'wajib_latih', of: ['kk', 'petugas'] }],
    notes: [
      'Kolom petugas (6-10) dihitung dari daftar petugas menurut penanda tugas dan jenis bencana yang ditangani; kolom 10 = petugas dengan sedikitnya satu penanda (tidak dijumlah ganda).',
      'Kolom 11 = kolom 4 + kolom 10 sesuai kepala kolom formulir; keterangan berkas kerja bergeser satu kolom (perlu konfirmasi BPBD).',
    ],
  };
}
