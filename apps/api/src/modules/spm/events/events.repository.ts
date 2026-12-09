import { emergencyStatus, type EventDto, HAZARDS, type HazardCode } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { type DisasterEventRow, disasterEvents, hazardTypes } from '../../../db/schema';

export type NewEvent = typeof disasterEvents.$inferInsert;

interface Raw {
  id: string;
  name: string;
  hazard_code: HazardCode;
  occurred_at: Date;
  reported_at: Date;
  location_text: string;
  kelurahan_id: string | null;
  kel: string | null;
  lat: number | null;
  lng: number | null;
  emergency_declared_at: Date | null;
  affected: string;
  officers: string;
  row_version: number;
}

const iso = (d: Date | string) => new Date(d).toISOString();

function toDto(r: Raw): EventDto {
  return {
    id: r.id,
    name: r.name,
    hazardType: r.hazard_code,
    occurredAt: iso(r.occurred_at),
    reportedAt: iso(r.reported_at),
    locationText: r.location_text,
    kelurahanId: r.kelurahan_id,
    kelurahanName: r.kel,
    latitude: r.lat === null ? null : Number(r.lat),
    longitude: r.lng === null ? null : Number(r.lng),
    emergencyDeclaredAt: r.emergency_declared_at ? iso(r.emergency_declared_at) : null,
    emergencyStatus: emergencyStatus(r.reported_at, r.emergency_declared_at),
    affectedCount: Number(r.affected),
    officerCount: Number(r.officers),
    rowVersion: r.row_version,
  };
}

@Injectable()
export class EventsRepository {
  constructor(private readonly dbs: DbService) {}

  async list(fiscalYearId: string, id?: string): Promise<EventDto[]> {
    const res = await this.dbs.db.execute(sql`
      SELECT e.id, e.name, h.code AS hazard_code, e.occurred_at, e.reported_at, e.location_text, e.kelurahan_id, k.name AS kel,
        ST_Y(e.location::geometry) AS lat, ST_X(e.location::geometry) AS lng, e.emergency_declared_at, e.row_version,
        (SELECT count(*) FROM affected_persons a WHERE a.event_id = e.id) AS affected,
        (SELECT count(*) FROM event_officers o WHERE o.event_id = e.id) AS officers
      FROM disaster_events e JOIN hazard_types h ON h.id = e.hazard_type_id LEFT JOIN regions k ON k.id = e.kelurahan_id
      WHERE e.fiscal_year_id = ${fiscalYearId} ${id ? sql`AND e.id = ${id}` : sql``}
      ORDER BY e.occurred_at, e.id`);
    return (res.rows as unknown as Raw[]).map(toDto);
  }

  async findDto(fiscalYearId: string, id: string): Promise<EventDto | null> {
    return (await this.list(fiscalYearId, id))[0] ?? null;
  }

  async findById(fiscalYearId: string, id: string): Promise<DisasterEventRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(disasterEvents)
      .where(and(eq(disasterEvents.fiscalYearId, fiscalYearId), eq(disasterEvents.id, id)))
      .limit(1);
    return row ?? null;
  }

  /** Id rujukan jenis bencana; baris rujukan dibuat dari daftar `HAZARDS` bila belum di-seed. */
  async hazardTypeId(code: HazardCode): Promise<string> {
    const find = () => this.dbs.db.select({ id: hazardTypes.id }).from(hazardTypes).where(eq(hazardTypes.code, code)).limit(1);
    const [row] = await find();
    if (row) return row.id;
    const h = HAZARDS.find((x) => x.code === code)!;
    await this.dbs.db.insert(hazardTypes).values({ code: h.code, name: h.name, bit: h.bit, formOrder: h.bit + 1 }).onConflictDoNothing();
    return (await find())[0]!.id;
  }

  async insert(values: NewEvent): Promise<DisasterEventRow> {
    const [row] = await this.dbs.db.insert(disasterEvents).values(values).returning();
    return row!;
  }

  async update(id: string, rowVersion: number, values: Partial<NewEvent>): Promise<DisasterEventRow | null> {
    const [row] = await this.dbs.db
      .update(disasterEvents)
      .set({ ...values, rowVersion: sql`${disasterEvents.rowVersion} + 1` })
      .where(and(eq(disasterEvents.id, id), eq(disasterEvents.rowVersion, rowVersion)))
      .returning();
    return row ?? null;
  }

  async setLocation(id: string, lat: number | null | undefined, lng: number | null | undefined): Promise<void> {
    const point = lat === null || lat === undefined || lng === null || lng === undefined ? sql`NULL` : sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
    await this.dbs.db.execute(sql`UPDATE disaster_events SET location = ${point} WHERE id = ${id}`);
  }
}
