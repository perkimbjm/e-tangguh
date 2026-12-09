import {
  type CellDefinition,
  decodeCellKey,
  encodeCellKey,
  RECAP_BUILDERS,
  type RecapDrilldown,
  type RecapFormCode,
  type RecapLayout,
  type RecapTable,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { RecapRepository } from './recap.repository';

const MEASURE_LABEL: Record<CellDefinition['measure'], string> = {
  jiwa: 'warga (jiwa)',
  kk: 'keluarga (KK)',
  kk_miskin: 'keluarga miskin (KK, kepala keluarga miskin)',
  kk_variasi: 'pasangan keluarga-variasi (penjumlahan KK seluruh variasi)',
  kelurahan: 'kelurahan dengan kawasan rawan',
  petugas: 'petugas',
};

@Injectable()
export class RecapService {
  constructor(
    private readonly repo: RecapRepository,
    private readonly years: FiscalYearsService,
  ) {}

  async layout(user: SessionUser, year: number, formCode: RecapFormCode, kelurahanId?: string) {
    const fy = await this.years.get(year);
    const scope = KelurahanScope.resolve(user, kelurahanId);
    const [kelurahan, variations] = await Promise.all([
      this.repo.kelurahanInZones(fy.id, scope),
      formCode === '5.A.3' ? this.repo.variations(fy.id, scope) : Promise.resolve([]),
    ]);
    return { fy, scope, layout: RECAP_BUILDERS[formCode]({ kelurahan, variations }) };
  }

  async table(user: SessionUser, year: number, formCode: RecapFormCode, kelurahanId?: string): Promise<RecapTable> {
    const { fy, scope, layout } = await this.layout(user, year, formCode, kelurahanId);
    const values = await this.repo.aggregate(fy.id, scope, layout.cells);
    return { formCode, year, columns: layout.columns, rows: assemble(layout, values), notes: layout.notes };
  }

  async drilldown(user: SessionUser, year: number, formCode: RecapFormCode, cellKey: string): Promise<RecapDrilldown> {
    const key = decodeCellKey(cellKey);
    if (!key || key.formCode !== formCode) throw Errors.notFound('Sel rekap tidak dikenal');
    const { fy, scope, layout } = await this.layout(user, year, formCode);
    const cell = layout.cells.find((c) => c.rowKey === key.rowKey && c.colKey === key.colKey);
    if (!cell) {
      if (layout.sums.some((s) => s.colKey === key.colKey)) {
        throw Errors.validation({ cellKey: 'Sel turunan (penjumlahan) ditelusuri lewat sel penyusunnya' });
      }
      throw Errors.notFound('Sel rekap tidak ditemukan');
    }
    const row = layout.rows.find((r) => r.key === cell.rowKey)!;
    const where = Object.values(row.labels).filter(Boolean).join(' · ');
    const description = `${MEASURE_LABEL[cell.measure]} — ${where}`;
    if (cell.source === 'officer') {
      return { cellKey, value: null, available: false, description: `${description}. Menunggu modul petugas/aparatur.`, rows: [] };
    }
    const rows = await this.repo.drill(fy.id, scope, cell);
    return { cellKey, value: rows.length, available: true, description, rows };
  }
}

/** Menggabungkan tata letak dan nilai; sel petugas null (belum tersedia); sel turunan dijumlah. */
export function assemble(layout: RecapLayout, values: Map<string, number>): RecapTable['rows'] {
  return layout.rows.map((row) => {
    const cells: RecapTable['rows'][number]['cells'] = {};
    for (const c of layout.cells.filter((x) => x.rowKey === row.key)) {
      const value = c.source === 'officer' ? null : (values.get(`${c.rowKey}|${c.colKey}`) ?? 0);
      cells[c.colKey] = { cellKey: encodeCellKey(layout.formCode, row.key, c.colKey), value };
    }
    for (const s of layout.sums) {
      const parts = s.of.map((k) => cells[k]?.value ?? null);
      const value = parts.some((v) => v === null) ? null : parts.reduce<number>((a, b) => a + (b ?? 0), 0);
      cells[s.colKey] = { cellKey: encodeCellKey(layout.formCode, row.key, s.colKey), value };
    }
    return { key: row.key, kind: row.kind, labels: row.labels, cells };
  });
}
