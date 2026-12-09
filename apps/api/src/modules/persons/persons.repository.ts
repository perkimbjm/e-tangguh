import { Injectable } from '@nestjs/common';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { DbService } from '../../db/db.module';
import { type FamilyRow, type PersonRow, families, persons } from '../../db/schema';

export type NewPerson = typeof persons.$inferInsert;
export type NewFamily = typeof families.$inferInsert;

@Injectable()
export class PersonsRepository {
  constructor(private readonly dbs: DbService) {}

  async findByNikHash(hash: Buffer): Promise<PersonRow | null> {
    const [row] = await this.dbs.db.select().from(persons).where(eq(persons.nikHash, hash)).limit(1);
    return row ?? null;
  }

  async findById(id: string): Promise<PersonRow | null> {
    const [row] = await this.dbs.db.select().from(persons).where(eq(persons.id, id)).limit(1);
    return row ?? null;
  }

  /** Menyisipkan bila belum ada; null bila `nik_hash` sudah dipakai (balapan). */
  async insertIfAbsent(values: NewPerson): Promise<PersonRow | null> {
    const [row] = await this.dbs.db.insert(persons).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  /**
   * Kandidat ganda untuk orang tanpa NIK: nama mirip (trigram ≥ 0,6) dan tanggal lahir sama,
   * atau kepala keluarga dari KK yang sama dengan nama mirip. Catatan yang sudah digabung diabaikan.
   */
  findDuplicateCandidates(input: {
    fullName: string;
    birthDate: string | null;
    familyId?: string | null;
    excludeId?: string;
  }): Promise<PersonRow[]> {
    const nameSim = sql`similarity(lower(${persons.fullName}), lower(${input.fullName})) >= 0.6`;
    const sameBirth = input.birthDate
      ? sql`${persons.birthDate} = ${input.birthDate}`
      : sql`${persons.birthDate} IS NULL`;
    const sameFamily = input.familyId
      ? sql`${persons.id} IN (SELECT ${families.headPersonId} FROM ${families} WHERE ${families.id} = ${input.familyId})`
      : sql`false`;
    return this.dbs.db
      .select()
      .from(persons)
      .where(
        and(
          isNull(persons.mergedIntoId),
          nameSim,
          sql`(${sameBirth} OR ${sameFamily})`,
          input.excludeId ? ne(persons.id, input.excludeId) : undefined,
        ),
      )
      .limit(10);
  }

  async findFamilyByHash(hash: Buffer): Promise<FamilyRow | null> {
    const [row] = await this.dbs.db.select().from(families).where(eq(families.kkHash, hash)).limit(1);
    return row ?? null;
  }

  async insertFamilyIfAbsent(values: NewFamily): Promise<FamilyRow | null> {
    const [row] = await this.dbs.db.insert(families).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  async setFamilyHead(familyId: string, personId: string): Promise<void> {
    await this.dbs.db.update(families).set({ headPersonId: personId }).where(eq(families.id, familyId));
  }
}
