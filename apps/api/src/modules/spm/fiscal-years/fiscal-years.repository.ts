import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { type FiscalYearRow, fiscalYears } from '../../../db/schema';

@Injectable()
export class FiscalYearsRepository {
  constructor(private readonly dbs: DbService) {}

  list(): Promise<FiscalYearRow[]> {
    return this.dbs.db.select().from(fiscalYears).orderBy(desc(fiscalYears.year));
  }

  async findByYear(year: number): Promise<FiscalYearRow | null> {
    const [row] = await this.dbs.db.select().from(fiscalYears).where(eq(fiscalYears.year, year)).limit(1);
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
    const [row] = await this.dbs.db.insert(fiscalYears).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  async update(id: string, values: Partial<typeof fiscalYears.$inferInsert>): Promise<FiscalYearRow> {
    const [row] = await this.dbs.db.update(fiscalYears).set(values).where(eq(fiscalYears.id, id)).returning();
    return row!;
  }
}
