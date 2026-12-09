import { kelurahanRows } from './rows';
import type { CellDefinition, RecapContext, RecapLayout, RecapLayoutColumn } from './types';

const OFFICER_COLS = [
  ['pns', 4, 'PNS'],
  ['tni', 5, 'TNI'],
  ['polri', 6, 'POLRI'],
  ['satlinmas', 7, 'Satlinmas'],
  ['kontrak', 8, 'Tenaga kontrak'],
] as const;

/** Form 5.A.4 (contracts/forms.md): aparatur per kelurahan wilayah tugas dan warga rawan. */
export function recap5A4(ctx: RecapContext): RecapLayout {
  const columns: RecapLayoutColumn[] = [
    { key: 'no', number: 1, header: 'No.', kind: 'label' },
    { key: 'kecamatan', number: 2, header: 'Kecamatan', kind: 'label' },
    { key: 'kelurahan', number: 3, header: 'Desa/Kelurahan', kind: 'label' },
    ...OFFICER_COLS.map(([key, number, header]) => ({ key, number, header, kind: 'count' as const })),
    { key: 'jiwa', number: 9, header: 'Jiwa', kind: 'count' },
    { key: 'kk', number: 10, header: 'KK', kind: 'count' },
    { key: 'kk_miskin', number: 11, header: 'KK miskin', kind: 'count' },
    { key: 'abk', number: 12, header: 'Berkebutuhan khusus (orang)', kind: 'count' },
    { key: 'rentan', number: 13, header: 'Kelompok rentan (orang)', kind: 'count' },
    { key: 'relawan', number: 14, header: 'Keterangan (relawan)', kind: 'count' },
  ];
  const rows = kelurahanRows(ctx.kelurahan, { subtotals: false });
  const cells: CellDefinition[] = [];
  const add = (rowKey: string, colKey: string, c: Omit<CellDefinition, 'formCode' | 'rowKey' | 'colKey'>) =>
    cells.push({ formCode: '5.A.4', rowKey, colKey, ...c });
  for (const { row, predicate } of rows) {
    for (const [key] of OFFICER_COLS) add(row.key, key, { source: 'officer', measure: 'petugas', predicate: { ...predicate, inZone: true, officerTag: `employment:${key}` } });
    add(row.key, 'jiwa', { source: 'resident', measure: 'jiwa', predicate });
    add(row.key, 'kk', { source: 'resident', measure: 'kk', predicate });
    add(row.key, 'kk_miskin', { source: 'resident', measure: 'kk_miskin', predicate });
    add(row.key, 'abk', { source: 'resident', measure: 'jiwa', predicate: { ...predicate, hasSpecialNeeds: true } });
    add(row.key, 'rentan', { source: 'resident', measure: 'jiwa', predicate: { ...predicate, vulnerableAge: true } });
    add(row.key, 'relawan', { source: 'officer', measure: 'petugas', predicate: { ...predicate, inZone: true, officerTag: 'role:relawan' } });
  }
  return {
    formCode: '5.A.4',
    columns,
    rows: rows.map((r) => r.row),
    cells,
    sums: [],
    notes: [
      'Kolom aparatur (4-8) dan keterangan relawan (14) dihitung dari daftar petugas menurut kelurahan wilayah tugas; hanya kelurahan yang memiliki kawasan rawan.',
      'KK miskin = keluarga yang kepala keluarganya tercatat miskin.',
      'Keterangan kolom 14 berisi jumlah relawan (tafsir penyusun; formulir tidak memiliki kolom relawan).',
    ],
  };
}
