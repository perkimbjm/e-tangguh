import { variationLabel } from '../hazards';
import { kelurahanRows } from './rows';
import type { CellDefinition, RecapContext, RecapLayout, RecapLayoutColumn } from './types';

/**
 * Form 5.A.3: baris kelurahan (dengan jumlah per kecamatan); untuk tiap variasi kerawanan yang
 * ada: kelompok jenis, KK, jiwa. Total KK = penjumlahan KK seluruh variasi (`kk_variasi`).
 */
export function recap5A3(ctx: RecapContext): RecapLayout {
  const variations = ctx.variations;
  const columns: RecapLayoutColumn[] = [
    { key: 'no', number: 1, header: 'No.', kind: 'label' },
    { key: 'kecamatan', number: 2, header: 'Kecamatan', kind: 'label' },
    { key: 'kelurahan', number: 3, header: 'Desa/Kelurahan', kind: 'label' },
  ];
  let n = 4;
  for (let i = 1; i <= variations.length; i++) {
    columns.push(
      { key: `v${i}_jenis`, number: n++, header: `Variasi ${i}: kelompok jenis`, kind: 'label' },
      { key: `v${i}_kk`, number: n++, header: `Variasi ${i}: KK`, kind: 'count' },
      { key: `v${i}_jiwa`, number: n++, header: `Variasi ${i}: jiwa`, kind: 'count' },
    );
  }
  columns.push(
    { key: 'total_kk', number: n++, header: 'Total KK', kind: 'count' },
    { key: 'total_jiwa', number: n, header: 'Total jiwa', kind: 'count' },
  );

  const rows = kelurahanRows(ctx.kelurahan, { subtotals: true });
  const cells: CellDefinition[] = [];
  for (const { row, predicate } of rows) {
    variations.forEach((mask, i) => {
      row.labels[`v${i + 1}_jenis`] = variationLabel(mask);
      const p = { ...predicate, hazardMask: mask };
      cells.push(
        { formCode: '5.A.3', rowKey: row.key, colKey: `v${i + 1}_kk`, source: 'resident', measure: 'kk', predicate: p },
        { formCode: '5.A.3', rowKey: row.key, colKey: `v${i + 1}_jiwa`, source: 'resident', measure: 'jiwa', predicate: p },
      );
    });
    cells.push(
      { formCode: '5.A.3', rowKey: row.key, colKey: 'total_kk', source: 'resident', measure: 'kk_variasi', predicate },
      { formCode: '5.A.3', rowKey: row.key, colKey: 'total_jiwa', source: 'resident', measure: 'jiwa', predicate },
    );
  }
  return {
    formCode: '5.A.3',
    columns,
    rows: rows.map((r) => r.row),
    cells,
    sums: [],
    notes: [
      'Jumlah kolom variasi mengikuti data tahun ini.',
      'Total KK adalah penjumlahan KK seluruh variasi; satu keluarga dengan anggota di dua variasi terhitung dua kali, sesuai rumus formulir.',
    ],
  };
}

