import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORM_DEFINITIONS, form5A3 } from './index';

const ref = (f: string) =>
  JSON.parse(readFileSync(path.resolve(__dirname, `../../../../../specs/002-spm-data-dasar/reference/form-headers/form-${f}.header.json`), 'utf8'));

describe('definisi formulir = rujukan kepala resmi', () => {
  it.each([
    ['5.A.1', '5a1'],
    ['5.A.2', '5a2'],
    ['5.A.3', '5a3'],
    ['5.A.4', '5a4'],
    ['5.A.5', '5a5'],
    ['5.A.6', '5a6'],
    ['5.A.7', '5a7'],
    ['5.A.8', '5a8'],
    ['5.A.9', '5a9'],
    ['5.A.10', '5a10'],
    ['5.A.11', '5a11'],
    ['5.A.12', '5a12'],
  ])('%s', (code, f) => {
    const r = ref(f);
    const d = FORM_DEFINITIONS[code]!;
    expect(d.cells).toEqual(r.cells);
    expect(d.mergedRanges).toEqual(r.merged_ranges);
    expect(d.headerLastRow).toBe(r.header_last_row);
  });

  it('5.A.3 berkolom dinamis: total KK = penjumlahan KK variasi', () => {
    const d = form5A3(5);
    expect(d.columns).toHaveLength(3 + 15 + 2);
    expect(d.cells.S5).toBe('19 = 5+8+11+14+17');
    expect(d.cells.M3).toBe('VARIASI 4');
  });
});
