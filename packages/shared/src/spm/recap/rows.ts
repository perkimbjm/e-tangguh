import type { RecapKelurahan, RecapLayoutRow, RecapPredicate } from './types';

export const rowKeys = {
  kelurahan: (id: string) => `kel:${id}`,
  kecamatan: (id: string) => `kec:${id}`,
  total: 'all',
  hazard: (code: string) => `hz:${code}`,
};

export interface KelurahanRowsOptions {
  /** Sisipkan baris jumlah per kecamatan sesudah kelurahannya (5.A.3). */
  subtotals: boolean;
}

/** Baris kelurahan (berurut kecamatan), opsional jumlah per kecamatan, lalu jumlah kota. */
export function kelurahanRows(
  list: RecapKelurahan[],
  opts: KelurahanRowsOptions,
): { row: RecapLayoutRow; predicate: RecapPredicate }[] {
  const out: { row: RecapLayoutRow; predicate: RecapPredicate }[] = [];
  let no = 0;
  for (let i = 0; i < list.length; i++) {
    const k = list[i]!;
    out.push({
      row: { key: rowKeys.kelurahan(k.id), kind: 'kelurahan', labels: { no: String(++no), kecamatan: k.kecamatanName, kelurahan: k.name } },
      predicate: { kelurahanId: k.id },
    });
    const next = list[i + 1];
    if (opts.subtotals && (!next || next.kecamatanId !== k.kecamatanId)) {
      out.push({
        row: { key: rowKeys.kecamatan(k.kecamatanId), kind: 'subtotal', labels: { no: '', kecamatan: `JUMLAH ${k.kecamatanName}`, kelurahan: '' } },
        predicate: { kecamatanId: k.kecamatanId },
      });
    }
  }
  if (list.length > 0) {
    out.push({ row: { key: rowKeys.total, kind: 'total', labels: { no: '', kecamatan: 'JUMLAH', kelurahan: '' } }, predicate: {} });
  }
  return out;
}
