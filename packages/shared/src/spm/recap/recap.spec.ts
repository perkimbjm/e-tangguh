import { describe, expect, it } from 'vitest';
import { RECAP_BUILDERS, decodeCellKey, encodeCellKey, recap5A3 } from './index';

const ctx = {
  kelurahan: [
    { id: 'k1', name: 'Kel A', kecamatanId: 'c1', kecamatanName: 'Kec 1' },
    { id: 'k2', name: 'Kel B', kecamatanId: 'c1', kecamatanName: 'Kec 1' },
    { id: 'k3', name: 'Kel C', kecamatanId: 'c2', kecamatanName: 'Kec 2' },
  ],
  variations: [4, 68],
};

describe('pustaka sel rekap', () => {
  it('cell_key dapat dibalik dan menolak masukan asing', () => {
    const k = encodeCellKey('5.A.4', 'kel:abc', 'jiwa');
    expect(decodeCellKey(k)).toEqual({ formCode: '5.A.4', rowKey: 'kel:abc', colKey: 'jiwa' });
    expect(decodeCellKey('!!')).toBeNull();
    expect(decodeCellKey(encodeCellKey('5.A.4', 'a', 'b').slice(0, 3))).toBeNull();
  });

  it('5.A.3: baris jumlah per kecamatan dan kolom variasi mengikuti data', () => {
    const l = recap5A3(ctx);
    expect(l.rows.map((r) => r.kind)).toEqual(['kelurahan', 'kelurahan', 'subtotal', 'kelurahan', 'subtotal', 'total']);
    expect(l.columns.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(l.rows[0]!.labels.v2_jenis).toBe('Banjir, Cuaca ekstrim / angin topan');
    expect(l.cells.filter((c) => c.rowKey === 'kec:c1' && c.colKey === 'v1_kk')[0]!.predicate).toEqual({ kecamatanId: 'c1', hazardMask: 4 });
  });

  it('setiap sel hitung punya tepat satu definisi', () => {
    for (const build of Object.values(RECAP_BUILDERS)) {
      const l = build(ctx);
      const keys = l.cells.map((c) => `${c.rowKey}|${c.colKey}`);
      expect(new Set(keys).size).toBe(keys.length);
      const counted = l.columns.filter((c) => c.kind === 'count' && !l.sums.some((s) => s.colKey === c.key));
      expect(keys.length).toBe(l.rows.length * counted.length);
    }
  });
});
