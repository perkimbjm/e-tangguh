import { Injectable } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { type FiscalYearRow, fiscalYears } from '../../../db/schema';

@Injectable()
export class FiscalYearsRepository {
  constructor(private readonly dbs: DbService) {}

  list(): Promise<FiscalYearRow[]> {
    return this.dbs.db.select().from(fiscalYears).orderBy(desc(fiscalYears.year));
  }

  async findByYear(year: number): Promise<FiscalYearRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.year, year))
      .limit(1);
    return row ?? null;
  }

  /** Mengunci baris tahun dalam transaksi berjalan (FOR UPDATE) agar status tidak berubah di tengah tulis. */
  async lockByYear(year: number): Promise<FiscalYearRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(fiscalYears)
      .where(eq(fiscalYears.year, year))
      .for('update')
      .limit(1);
    return row ?? null;
  }

  async insert(values: typeof fiscalYears.$inferInsert): Promise<FiscalYearRow | null> {
    const [row] = await this.dbs.db
      .insert(fiscalYears)
      .values(values)
      .onConflictDoNothing()
      .returning();
    return row ?? null;
  }

  async update(
    id: string,
    values: Partial<typeof fiscalYears.$inferInsert>,
  ): Promise<FiscalYearRow> {
    const [row] = await this.dbs.db
      .update(fiscalYears)
      .set(values)
      .where(eq(fiscalYears.id, id))
      .returning();
    return row!;
  }

  /**
   * Menghitung ulang `resident_records.age_group` setelah tanggal acuan/batas umur diubah.
   * Baris dengan koreksi manual (`age_group_override_reason`) tidak disentuh. Rumus sama dengan
   * `ageGroup()` di paket bersama: umur penuh pada tanggal acuan.
   */
  async recomputeAgeGroups(fy: FiscalYearRow): Promise<number> {
    const b = fy.ageBands as { childFrom: number; adultFrom: number; elderlyFrom: number };
    const res = await this.dbs.db.execute(sql`
      UPDATE resident_records r SET age_group = (CASE
          WHEN x.a < ${b.childFrom} THEN 'balita'
          WHEN x.a < ${b.adultFrom} THEN 'anak'
          WHEN x.a >= ${b.elderlyFrom} THEN 'lansia'
          ELSE 'dewasa' END)::age_group,
        updated_at = now()
      FROM persons p,
        LATERAL (SELECT GREATEST(0, date_part('year', age(${fy.ageReferenceDate}::date, p.birth_date)))::int AS a) x
      WHERE p.id = r.person_id AND r.fiscal_year_id = ${fy.id}
        AND r.age_group_override_reason IS NULL AND p.birth_date IS NOT NULL`);
    return res.rowCount ?? 0;
  }
}
