import { columnLetter, type FormColumn, type FormDefinition, REGULATION_REF } from './types';

/**
 * Form 5.A.3 dengan `k` kelompok variasi (kolom dinamis, contracts/forms.md). Untuk k = 3 dan
 * `template: true` kepala sama persis dengan reference/form-headers/form-5a3.header.json
 * (variasi terakhir berlabel "VARIASI n"); ekspor memakai label bernomor.
 */
export function form5A3(k: number, opts: { template?: boolean } = {}): FormDefinition {
  const groups = Math.max(1, k);
  const L = columnLetter;
  const cells: Record<string, string> = {
    A1: 'FORM 5.A.3 REKAPITULASI KELOMPOK WARGA NEGARA BERDASARKAN KELOMPOK KERAWANAN DESA',
    A2: 'NO.',
    B2: 'KECAMATAN',
    C2: 'DESA/ KELURAHAN',
    D2: 'REKAPITULASI KELOMPOK WARGA NEGARA BERDASARKAN KELOMPOK KERAWANAN',
    A5: '1',
    B5: '2',
    C5: '3',
  };
  const columns: FormColumn[] = [
    { number: 1, letter: 'A', key: 'no', input: false },
    { number: 2, letter: 'B', key: 'kecamatan', input: false },
    { number: 3, letter: 'C', key: 'kelurahan', input: false },
  ];
  const merges = ['A2:A4', 'B2:B4', 'C2:C4'];
  const kkNumbers: number[] = [];
  const jiwaNumbers: number[] = [];
  for (let g = 0; g < groups; g++) {
    const c = 4 + g * 3;
    const label = opts.template && g === groups - 1 && groups > 2 ? 'VARIASI n' : `VARIASI ${g + 1}`;
    cells[`${L(c)}3`] = label;
    cells[`${L(c)}4`] = 'KELOMPOK JENIS';
    cells[`${L(c + 1)}4`] = 'KK';
    cells[`${L(c + 2)}4`] = 'JIWA';
    for (let i = 0; i < 3; i++) cells[`${L(c + i)}5`] = String(c + i);
    merges.push(`${L(c)}3:${L(c + 2)}3`);
    columns.push(
      { number: c, letter: L(c), key: `v${g + 1}_jenis`, input: false },
      { number: c + 1, letter: L(c + 1), key: `v${g + 1}_kk`, input: false },
      { number: c + 2, letter: L(c + 2), key: `v${g + 1}_jiwa`, input: false },
    );
    kkNumbers.push(c + 1);
    jiwaNumbers.push(c + 2);
  }
  const t = 4 + groups * 3;
  cells[`${L(t)}2`] = 'TOTAL';
  cells[`${L(t)}4`] = 'KK';
  cells[`${L(t + 1)}4`] = 'JIWA';
  cells[`${L(t)}5`] = `${t} = ${kkNumbers.join('+')}`;
  cells[`${L(t + 1)}5`] = `${t + 1} = ${jiwaNumbers.join('+')}`;
  columns.push(
    { number: t, letter: L(t), key: 'total_kk', input: false },
    { number: t + 1, letter: L(t + 1), key: 'total_jiwa', input: false },
  );
  // Urutan sel gabung mengikuti rujukan: judul, kolom tetap, kepala variasi, lalu total.
  const mergedRanges = [`A1:${L(t + 2)}1`, ...merges.slice(0, 3), `D2:${L(t - 1)}2`, ...merges.slice(3), `${L(t)}2:${L(t + 1)}3`];
  return {
    formCode: '5.A.3',
    version: 1,
    regulationRef: REGULATION_REF,
    effectiveFrom: '2026-01-01',
    title: 'REKAPITULASI KELOMPOK WARGA NEGARA BERDASARKAN KELOMPOK KERAWANAN DESA',
    sheetName: '5.A.3 REKAPITULASI KELOMPOK WAR',
    headerLastRow: 5,
    cells,
    mergedRanges,
    columns,
  };
}

export const form5A3Template = form5A3(3, { template: true });
