import type { OfficerDto, OfficerListQuery } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DbService } from '../../../db/db.module';
import { officerRecords, type OfficerRecordRow, persons, regions, residentRecords } from '../../../db/schema';
import { maskId16 } from '../../persons/nik';

const duty = alias(regions, 'duty_kel');
const post = alias(regions, 'post_kel');

const columns = {
  o: officerRecords,
  fullName: persons.fullName,
  gender: persons.gender,
  nikLast4: persons.nikLast4,
  dutyName: duty.name,
  postName: post.name,
  isResident: sql<boolean>`EXISTS (SELECT 1 FROM resident_records rr WHERE rr.person_id = ${officerRecords.personId} AND rr.fiscal_year_id = ${officerRecords.fiscalYearId})`,
};

type Joined = { o: OfficerRecordRow; fullName: string; gender: 'L' | 'P'; nikLast4: string | null; dutyName: string | null; postName: string | null; isResident: boolean };

export function toOfficerDto(j: Joined): OfficerDto {
  const o = j.o;
  return {
    id: o.id,
    personId: o.personId,
    volunteerId: o.volunteerId,
    fullName: j.fullName,
    nikMasked: maskId16(j.nikLast4),
    noNik: j.nikLast4 === null,
    gender: j.gender,
    position: o.position,
    employmentStatus: o.employmentStatus,
    dutyKelurahanId: o.dutyKelurahanId,
    dutyKelurahanName: j.dutyName,
    certifications: o.certifications,
    isTrcKlb: o.isTrcKlb,
    isTrcPdb: o.isTrcPdb,
    isPpe: o.isPpe,
    isOps: o.isOps,
    postType: o.postType,
    postKelurahanId: o.postKelurahanId,
    postKelurahanName: j.postName,
    hazardMask: o.hazardMask,
    note: o.note,
    isResident: Boolean(j.isResident),
    rowVersion: o.rowVersion,
  };
}

export type NewOfficer = typeof officerRecords.$inferInsert;

@Injectable()
export class OfficersRepository {
  constructor(private readonly dbs: DbService) {}

  private base() {
    return this.dbs.db
      .select(columns)
      .from(officerRecords)
      .innerJoin(persons, eq(persons.id, officerRecords.personId))
      .leftJoin(duty, eq(duty.id, officerRecords.dutyKelurahanId))
      .leftJoin(post, eq(post.id, officerRecords.postKelurahanId));
  }

  async list(fiscalYearId: string, q: OfficerListQuery): Promise<OfficerDto[]> {
    const conds: SQL[] = [eq(officerRecords.fiscalYearId, fiscalYearId)];
    if (q.kelurahanId) conds.push(eq(officerRecords.dutyKelurahanId, q.kelurahanId));
    if (q.position) conds.push(eq(officerRecords.position, q.position));
    if (q.q) conds.push(ilike(persons.fullName, `%${q.q.replace(/[%_\\]/g, '\\$&')}%`));
    const rows = await this.base()
      .where(and(...conds))
      .orderBy(asc(persons.fullName), asc(officerRecords.id))
      .limit(2000);
    return rows.map(toOfficerDto);
  }

  async findDto(fiscalYearId: string, id: string): Promise<OfficerDto | null> {
    const [row] = await this.base()
      .where(and(eq(officerRecords.fiscalYearId, fiscalYearId), eq(officerRecords.id, id)))
      .limit(1);
    return row ? toOfficerDto(row) : null;
  }

  async findById(fiscalYearId: string, id: string): Promise<OfficerRecordRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(officerRecords)
      .where(and(eq(officerRecords.fiscalYearId, fiscalYearId), eq(officerRecords.id, id)))
      .limit(1);
    return row ?? null;
  }

  async findByPerson(fiscalYearId: string, personId: string): Promise<OfficerRecordRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(officerRecords)
      .where(and(eq(officerRecords.fiscalYearId, fiscalYearId), eq(officerRecords.personId, personId)))
      .limit(1);
    return row ?? null;
  }

  async insert(values: NewOfficer): Promise<OfficerRecordRow | null> {
    const [row] = await this.dbs.db.insert(officerRecords).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  /** Ubah dengan pemeriksaan `row_version`; null = versi usang. */
  async update(id: string, rowVersion: number, values: Partial<NewOfficer>): Promise<OfficerRecordRow | null> {
    const [row] = await this.dbs.db
      .update(officerRecords)
      .set({ ...values, rowVersion: sql`${officerRecords.rowVersion} + 1` })
      .where(and(eq(officerRecords.id, id), eq(officerRecords.rowVersion, rowVersion)))
      .returning();
    return row ?? null;
  }

  async updateVersionless(id: string, values: Partial<NewOfficer>): Promise<void> {
    await this.dbs.db
      .update(officerRecords)
      .set({ ...values, rowVersion: sql`${officerRecords.rowVersion} + 1` })
      .where(eq(officerRecords.id, id));
  }

  async remove(id: string): Promise<void> {
    await this.dbs.db.delete(officerRecords).where(eq(officerRecords.id, id));
  }

  /** Apakah orang ini juga warga kawasan rawan tahun ini (data diri diambil dari sana). */
  async residentOf(fiscalYearId: string, personId: string) {
    const [row] = await this.dbs.db
      .select({ id: residentRecords.id })
      .from(residentRecords)
      .where(and(eq(residentRecords.fiscalYearId, fiscalYearId), eq(residentRecords.personId, personId)))
      .limit(1);
    return row ?? null;
  }
}
