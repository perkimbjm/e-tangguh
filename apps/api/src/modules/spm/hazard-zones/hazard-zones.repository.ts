import type { HazardZoneDto } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { type HazardZoneRow, hazardZones, regions, residentRecords } from '../../../db/schema';

const dto = {
  id: hazardZones.id,
  kelurahanId: hazardZones.kelurahanId,
  kelurahanName: regions.name,
  rw: hazardZones.rw,
  rt: hazardZones.rt,
  hazardMask: hazardZones.hazardMask,
  basis: hazardZones.basis,
  basisRef: hazardZones.basisRef,
};

@Injectable()
export class HazardZonesRepository {
  constructor(private readonly dbs: DbService) {}

  list(fiscalYearId: string, kelurahanId: string | null): Promise<HazardZoneDto[]> {
    const conds: SQL[] = [eq(hazardZones.fiscalYearId, fiscalYearId)];
    if (kelurahanId) conds.push(eq(hazardZones.kelurahanId, kelurahanId));
    return this.dbs.db
      .select(dto)
      .from(hazardZones)
      .innerJoin(regions, eq(regions.id, hazardZones.kelurahanId))
      .where(and(...conds))
      .orderBy(asc(regions.name), asc(hazardZones.rw), asc(hazardZones.rt));
  }

  async findById(fiscalYearId: string, id: string): Promise<HazardZoneRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(hazardZones)
      .where(and(eq(hazardZones.id, id), eq(hazardZones.fiscalYearId, fiscalYearId)))
      .limit(1);
    return row ?? null;
  }

  async insert(values: typeof hazardZones.$inferInsert): Promise<HazardZoneRow | null> {
    const [row] = await this.dbs.db.insert(hazardZones).values(values).onConflictDoNothing().returning();
    return row ?? null;
  }

  async update(id: string, values: Partial<typeof hazardZones.$inferInsert>): Promise<HazardZoneRow> {
    const [row] = await this.dbs.db.update(hazardZones).set(values).where(eq(hazardZones.id, id)).returning();
    return row!;
  }

  async isUsed(id: string): Promise<boolean> {
    const rows = await this.dbs.db
      .select({ id: residentRecords.id })
      .from(residentRecords)
      .where(eq(residentRecords.hazardZoneId, id))
      .limit(1);
    return rows.length > 0;
  }

  async delete(id: string): Promise<void> {
    await this.dbs.db.delete(hazardZones).where(eq(hazardZones.id, id));
  }

  /**
   * Kawasan untuk satu alamat: RT yang ditetapkan khusus lebih diutamakan daripada kawasan
   * "seluruh RW" (rt null). Null bila RT/RW tidak termasuk kawasan rawan.
   */
  async resolve(fiscalYearId: string, kelurahanId: string, rw: string, rt: string): Promise<HazardZoneRow | null> {
    const rows = await this.dbs.db
      .select()
      .from(hazardZones)
      .where(
        and(
          eq(hazardZones.fiscalYearId, fiscalYearId),
          eq(hazardZones.kelurahanId, kelurahanId),
          eq(hazardZones.rw, rw),
          or(eq(hazardZones.rt, rt), isNull(hazardZones.rt)),
        ),
      );
    return rows.find((z) => z.rt === rt) ?? rows[0] ?? null;
  }

  /** Semua kawasan untuk beberapa kelurahan sekaligus (validasi impor). */
  forKelurahans(fiscalYearId: string, kelurahanIds: string[]): Promise<HazardZoneRow[]> {
    if (kelurahanIds.length === 0) return Promise.resolve([]);
    return this.dbs.db
      .select()
      .from(hazardZones)
      .where(and(eq(hazardZones.fiscalYearId, fiscalYearId), inArray(hazardZones.kelurahanId, kelurahanIds)));
  }
}

/** Pencocokan di memori dengan aturan sama seperti `resolve`. */
export function matchZone(zones: HazardZoneRow[], kelurahanId: string, rw: string, rt: string): HazardZoneRow | null {
  let wholeRw: HazardZoneRow | null = null;
  for (const z of zones) {
    if (z.kelurahanId !== kelurahanId || z.rw !== rw) continue;
    if (z.rt === rt) return z;
    if (z.rt === null) wholeRw = z;
  }
  return wholeRw;
}
