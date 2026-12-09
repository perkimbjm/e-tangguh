import type { CompletenessRow, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, type SQL, sql } from 'drizzle-orm';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { DbService } from '../../../db/db.module';
import { persons, regions, residentRecords } from '../../../db/schema';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';

/**
 * Ringkasan kelengkapan per kelurahan (FR-018), warga aktif saja.
 * "Belum lengkap" = tanpa nomor KK, tanpa tempat lahir, atau tanpa tanggal lahir.
 */
@Injectable()
export class CompletenessService {
  constructor(
    private readonly dbs: DbService,
    private readonly years: FiscalYearsService,
  ) {}

  async summary(user: SessionUser, year: number, kelurahanId?: string): Promise<CompletenessRow[]> {
    const fy = await this.years.get(year);
    const kel = KelurahanScope.resolve(user, kelurahanId);
    const conds: SQL[] = [eq(residentRecords.fiscalYearId, fy.id), eq(residentRecords.isActive, true)];
    if (kel) conds.push(eq(residentRecords.kelurahanId, kel));
    const count = (cond: SQL) => sql<number>`count(*) FILTER (WHERE ${cond})::int`;
    return this.dbs.db
      .select({
        kelurahanId: residentRecords.kelurahanId,
        kelurahanName: regions.name,
        total: sql<number>`count(*)::int`,
        pending: count(sql`${residentRecords.approvalStatus} = 'menunggu'`),
        returned: count(sql`${residentRecords.approvalStatus} = 'dikembalikan'`),
        incomplete: count(
          sql`${residentRecords.familyId} IS NULL OR ${persons.birthPlace} IS NULL OR ${persons.birthDate} IS NULL`,
        ),
        withoutNik: count(sql`${persons.nikHash} IS NULL`),
      })
      .from(residentRecords)
      .innerJoin(persons, eq(persons.id, residentRecords.personId))
      .innerJoin(regions, eq(regions.id, residentRecords.kelurahanId))
      .where(and(...conds))
      .groupBy(residentRecords.kelurahanId, regions.name)
      .orderBy(asc(regions.name));
  }
}
