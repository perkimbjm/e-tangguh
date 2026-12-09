import type { ApprovalStatus, ResidentListQuery } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { families, persons, regions, residentRecords, type ResidentRecordRow } from '../../../db/schema';

/** Kolom gabungan warga + orang + keluarga + nama kelurahan. */
const joined = {
  rr: residentRecords,
  fullName: persons.fullName,
  gender: persons.gender,
  birthPlace: persons.birthPlace,
  birthDate: persons.birthDate,
  nikEnc: persons.nikEnc,
  nikLast4: persons.nikLast4,
  noNikReason: persons.noNikReason,
  kkEnc: families.kkEnc,
  kkLast4: families.kkLast4,
  kelurahanName: regions.name,
};

export type JoinedResident = {
  rr: ResidentRecordRow;
  fullName: string;
  gender: 'L' | 'P';
  birthPlace: string | null;
  birthDate: string | null;
  nikEnc: Buffer | null;
  nikLast4: string | null;
  noNikReason: string | null;
  kkEnc: Buffer | null;
  kkLast4: string | null;
  kelurahanName: string;
};

export function encodeCursor(name: string, id: string): string {
  return Buffer.from(JSON.stringify([name, id])).toString('base64url');
}

function decodeCursor(c: string): [string, string] | null {
  try {
    const v = JSON.parse(Buffer.from(c, 'base64url').toString('utf8')) as unknown;
    return Array.isArray(v) && typeof v[0] === 'string' && typeof v[1] === 'string' ? [v[0], v[1]] : null;
  } catch {
    return null;
  }
}

@Injectable()
export class ResidentsRepository {
  constructor(private readonly dbs: DbService) {}

  private base() {
    return this.dbs.db
      .select(joined)
      .from(residentRecords)
      .innerJoin(persons, eq(persons.id, residentRecords.personId))
      .innerJoin(regions, eq(regions.id, residentRecords.kelurahanId))
      .leftJoin(families, eq(families.id, residentRecords.familyId));
  }

  /**
   * Daftar berkursor (urut nama, lalu id). `kelurahanId` WAJIB berasal dari KelurahanScope.
   */
  async list(
    fiscalYearId: string,
    kelurahanId: string | null,
    q: ResidentListQuery,
    nikHash: Buffer | null,
  ): Promise<{ rows: JoinedResident[]; nextCursor: string | null }> {
    const conds: SQL[] = [eq(residentRecords.fiscalYearId, fiscalYearId)];
    if (kelurahanId) conds.push(eq(residentRecords.kelurahanId, kelurahanId));
    if (q.rw) conds.push(eq(residentRecords.rw, q.rw));
    if (q.rt) conds.push(eq(residentRecords.rt, q.rt));
    if (q.status) conds.push(eq(residentRecords.approvalStatus, q.status));
    if (q.batchId) conds.push(eq(residentRecords.importBatchId, q.batchId));
    if (q.active !== 'semua') conds.push(eq(residentRecords.isActive, q.active === 'ya'));
    if (nikHash) conds.push(eq(persons.nikHash, nikHash));
    if (q.q) conds.push(sql`(${persons.fullName} ILIKE ${'%' + q.q.replace(/[%_\\]/g, '\\$&') + '%'} OR ${persons.fullName} % ${q.q})`);
    const cur = q.cursor ? decodeCursor(q.cursor) : null;
    if (cur) {
      conds.push(or(gt(persons.fullName, cur[0]), and(eq(persons.fullName, cur[0]), gt(residentRecords.id, cur[1])))!);
    }
    const rows = (await this.base()
      .where(and(...conds))
      .orderBy(asc(persons.fullName), asc(residentRecords.id))
      .limit(q.limit + 1)) as JoinedResident[];
    const hasMore = rows.length > q.limit;
    const page = hasMore ? rows.slice(0, q.limit) : rows;
    const last = page[page.length - 1];
    return { rows: page, nextCursor: hasMore && last ? encodeCursor(last.fullName, last.rr.id) : null };
  }

  async findJoined(fiscalYearId: string, id: string): Promise<JoinedResident | null> {
    const [row] = (await this.base()
      .where(and(eq(residentRecords.fiscalYearId, fiscalYearId), eq(residentRecords.id, id)))
      .limit(1)) as JoinedResident[];
    return row ?? null;
  }

  async findByPerson(fiscalYearId: string, personId: string): Promise<ResidentRecordRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(residentRecords)
      .where(and(eq(residentRecords.fiscalYearId, fiscalYearId), eq(residentRecords.personId, personId)))
      .limit(1);
    return row ?? null;
  }

  async insert(values: typeof residentRecords.$inferInsert): Promise<ResidentRecordRow | null> {
    const [row] = await this.dbs.db.insert(residentRecords).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  async findById(id: string): Promise<ResidentRecordRow | null> {
    const [row] = await this.dbs.db.select().from(residentRecords).where(eq(residentRecords.id, id)).limit(1);
    return row ?? null;
  }

  /** Ubah tanpa pemeriksaan versi (impor terkonfirmasi), tetap menaikkan `row_version`. */
  async updateVersionless(id: string, values: Partial<typeof residentRecords.$inferInsert>): Promise<void> {
    await this.dbs.db
      .update(residentRecords)
      .set({ ...values, rowVersion: sql`${residentRecords.rowVersion} + 1` })
      .where(eq(residentRecords.id, id));
  }

  /** Ubah dengan kunci optimistik; null bila `row_version` usang. */
  async updateVersioned(
    id: string,
    rowVersion: number,
    values: Partial<typeof residentRecords.$inferInsert>,
  ): Promise<ResidentRecordRow | null> {
    const [row] = await this.dbs.db
      .update(residentRecords)
      .set({ ...values, rowVersion: sql`${residentRecords.rowVersion} + 1` })
      .where(and(eq(residentRecords.id, id), eq(residentRecords.rowVersion, rowVersion)))
      .returning();
    return row ?? null;
  }

  /** Untuk impor: catatan tahun ini milik orang ber-NIK tertentu. */
  findByNikHashes(fiscalYearId: string, hashes: Buffer[]) {
    if (hashes.length === 0) return Promise.resolve([]);
    return this.dbs.db
      .select({ nikHash: persons.nikHash, rr: residentRecords, kkHash: families.kkHash })
      .from(residentRecords)
      .innerJoin(persons, eq(persons.id, residentRecords.personId))
      .leftJoin(families, eq(families.id, residentRecords.familyId))
      .where(and(eq(residentRecords.fiscalYearId, fiscalYearId), inArray(persons.nikHash, hashes)));
  }

  /** Untuk impor: kandidat kunci alami orang tanpa NIK (nama, tanggal lahir, KK). */
  findNoNikByNames(fiscalYearId: string, lowerNames: string[]) {
    if (lowerNames.length === 0) return Promise.resolve([]);
    return this.dbs.db
      .select({
        lowerName: sql<string>`lower(${persons.fullName})`,
        birthDate: persons.birthDate,
        rr: residentRecords,
        kkHash: families.kkHash,
      })
      .from(residentRecords)
      .innerJoin(persons, eq(persons.id, residentRecords.personId))
      .leftJoin(families, eq(families.id, residentRecords.familyId))
      .where(
        and(
          eq(residentRecords.fiscalYearId, fiscalYearId),
          isNull(persons.nikHash),
          inArray(sql`lower(${persons.fullName})`, lowerNames),
        ),
      );
  }

  /** Mengubah status persetujuan baris `menunggu` sesuai pemilih; mengembalikan jumlah. */
  async setApproval(
    fiscalYearId: string,
    where: { batchId?: string; kelurahanId?: string; ids?: string[] },
    status: ApprovalStatus,
    actorId: string,
    note: string | null,
  ): Promise<number> {
    const conds: SQL[] = [
      eq(residentRecords.fiscalYearId, fiscalYearId),
      eq(residentRecords.approvalStatus, 'menunggu'),
    ];
    if (where.batchId) conds.push(eq(residentRecords.importBatchId, where.batchId));
    if (where.kelurahanId) conds.push(eq(residentRecords.kelurahanId, where.kelurahanId));
    if (where.ids) conds.push(inArray(residentRecords.id, where.ids));
    const rows = await this.dbs.db
      .update(residentRecords)
      .set({
        approvalStatus: status,
        approvalNote: note,
        approvedBy: status === 'disetujui' ? actorId : null,
        approvedAt: status === 'disetujui' ? new Date() : null,
        rowVersion: sql`${residentRecords.rowVersion} + 1`,
      })
      .where(and(...conds))
      .returning({ id: residentRecords.id });
    return rows.length;
  }
}
