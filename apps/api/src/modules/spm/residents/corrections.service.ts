import type { CorrectionCreateInput, CorrectionResolveInput, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { Errors } from '../../../common/errors/api-exception';
import { DbService } from '../../../db/db.module';
import { dataCorrections, persons } from '../../../db/schema';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';

@Injectable()
export class CorrectionsService {
  constructor(
    private readonly dbs: DbService,
    private readonly years: FiscalYearsService,
  ) {}

  async list(year: number) {
    const fy = await this.years.get(year);
    return this.dbs.db
      .select({
        id: dataCorrections.id,
        personId: dataCorrections.personId,
        fullName: persons.fullName,
        requestedVia: dataCorrections.requestedVia,
        message: dataCorrections.message,
        status: dataCorrections.status,
        resolutionNote: dataCorrections.resolutionNote,
        createdAt: dataCorrections.createdAt,
      })
      .from(dataCorrections)
      .innerJoin(persons, eq(persons.id, dataCorrections.personId))
      .where(eq(dataCorrections.fiscalYearId, fy.id))
      .orderBy(desc(dataCorrections.createdAt));
  }

  async create(user: SessionUser, year: number, input: CorrectionCreateInput) {
    const fy = await this.years.get(year);
    const [p] = await this.dbs.db.select({ id: persons.id }).from(persons).where(eq(persons.id, input.personId));
    if (!p) throw Errors.validation({ personId: 'Orang tidak ditemukan' });
    const [row] = await this.dbs.db
      .insert(dataCorrections)
      .values({ ...input, fiscalYearId: fy.id, createdBy: user.id })
      .returning();
    return row!;
  }

  async resolve(user: SessionUser, year: number, id: string, input: CorrectionResolveInput) {
    const fy = await this.years.get(year);
    const [row] = await this.dbs.db
      .update(dataCorrections)
      .set({ status: input.status, resolutionNote: input.resolutionNote, resolvedBy: user.id })
      .where(and(eq(dataCorrections.id, id), eq(dataCorrections.fiscalYearId, fy.id), eq(dataCorrections.status, 'diajukan')))
      .returning();
    if (!row) throw Errors.notFound('Permintaan pembetulan tidak ditemukan atau sudah diselesaikan');
    return row;
  }
}
