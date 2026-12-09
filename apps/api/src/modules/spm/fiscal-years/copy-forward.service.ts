import type { CopyForwardSummary } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { type SQL, getTableColumns, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { DbService } from '../../../db/db.module';
import {
  type FiscalYearRow,
  equipment,
  hazardZones,
  logisticsStock,
  officerRecords,
  residentRecords,
} from '../../../db/schema';

type Overrides = Record<string, SQL>;

/**
 * Salin maju data dasar ke tahun anggaran baru (T119). Hanya data "keadaan" yang dibawa:
 * kawasan rawan, warga aktif yang telah disetujui, petugas, peralatan, dan logistik. Kejadian,
 * terdampak, petugas kejadian, koreksi, dan riwayat impor tidak disalin. Kolom terenkripsi disalin
 * apa adanya (kunci yang sama), sehingga tidak ada nilai polos yang melewati aplikasi.
 */
@Injectable()
export class CopyForwardService {
  constructor(private readonly dbs: DbService) {}

  /** Wajib dipanggil di dalam transaksi (tabel sementara `zone_map` dibuang saat commit). */
  async copy(
    source: FiscalYearRow,
    target: FiscalYearRow,
    actorId: string,
  ): Promise<CopyForwardSummary> {
    const db = this.dbs.db;
    await db.execute(sql`
      CREATE TEMP TABLE zone_map ON COMMIT DROP AS
      SELECT id AS old_id, gen_random_uuid() AS new_id FROM hazard_zones WHERE fiscal_year_id = ${source.id}`);
    const common = (): Overrides => ({
      fiscal_year_id: sql`${target.id}::uuid`,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      created_by: sql`${actorId}::uuid`,
      row_version: sql`1`,
      import_batch_id: sql`NULL`,
    });

    const hazardZonesN = await this.insertSelect(
      hazardZones,
      { ...common(), id: sql`m.new_id` },
      sql`hazard_zones s JOIN zone_map m ON m.old_id = s.id`,
      sql`TRUE`,
    );
    const residents = await this.insertSelect(
      residentRecords,
      {
        ...common(),
        hazard_zone_id: sql`(SELECT new_id FROM zone_map WHERE old_id = s.hazard_zone_id)`,
      },
      sql`resident_records s`,
      sql`s.fiscal_year_id = ${source.id} AND s.is_active AND s.approval_status = 'disetujui'`,
    );
    const where = sql`s.fiscal_year_id = ${source.id}`;
    const officers = await this.insertSelect(
      officerRecords,
      common(),
      sql`officer_records s`,
      where,
    );
    const equipmentN = await this.insertSelect(equipment, common(), sql`equipment s`, where);
    const logistics = await this.insertSelect(
      logisticsStock,
      common(),
      sql`logistics_stock s`,
      where,
    );
    return { hazardZones: hazardZonesN, residents, officers, equipment: equipmentN, logistics };
  }

  /** INSERT … SELECT dengan daftar kolom dari skema Drizzle; `id` dibuat baru kecuali ditimpa. */
  private async insertSelect(
    table: PgTable,
    overrides: Overrides,
    from: SQL,
    where: SQL,
  ): Promise<number> {
    const names = Object.values(getTableColumns(table))
      .map((c) => c.name)
      .filter((n) => n !== 'id' || overrides.id);
    const target = sql.join(
      names.map((n) => sql.identifier(n)),
      sql`, `,
    );
    const exprs = sql.join(
      names.map((n) => overrides[n] ?? sql`s.${sql.identifier(n)}`),
      sql`, `,
    );
    const res = await this.dbs.db.execute(
      sql`INSERT INTO ${table} (${target}) SELECT ${exprs} FROM ${from} WHERE ${where}`,
    );
    return res.rowCount ?? 0;
  }
}
