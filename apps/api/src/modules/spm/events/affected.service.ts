import type { AffectedCreateInput, AffectedDto, AffectedHistoryDto, AffectedUpdateInput, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Errors } from '../../../common/errors/api-exception';
import { DbService } from '../../../db/db.module';
import { affectedPersons, affectedStatusHistory, persons } from '../../../db/schema';
import { maskId16 } from '../../persons/nik';
import { PersonsService } from '../../persons/persons.service';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { EventsService } from './events.service';

interface Raw {
  id: string;
  person_id: string;
  full_name: string;
  nik_last4: string | null;
  gender: 'L' | 'P';
  kel: string | null;
  is_resident: boolean;
  status: AffectedDto['status'];
  is_displaced: boolean;
  status_updated_at: Date;
  row_version: number;
  history: AffectedHistoryDto[] | null;
}

/** Warga terdampak per kejadian: data diri dari `persons`; setiap perubahan status ditulis ke riwayat. */
@Injectable()
export class AffectedService {
  constructor(
    private readonly dbs: DbService,
    private readonly years: FiscalYearsService,
    private readonly events: EventsService,
    private readonly persons: PersonsService,
  ) {}

  async list(year: number, eventId: string, personId?: string): Promise<AffectedDto[]> {
    const fy = await this.years.get(year);
    const res = await this.dbs.db.execute(sql`
      SELECT a.id, a.person_id, p.full_name, p.nik_last4, p.gender, k.name AS kel, (r.id IS NOT NULL) AS is_resident,
        a.status, a.is_displaced, a.status_updated_at, a.row_version,
        (SELECT json_agg(json_build_object('status', h.status, 'isDisplaced', h.is_displaced,
            'changedAt', to_char(h.changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'note', h.note) ORDER BY h.id)
          FROM affected_status_history h WHERE h.affected_person_id = a.id) AS history
      FROM affected_persons a
        JOIN persons p ON p.id = a.person_id
        LEFT JOIN resident_records r ON r.person_id = a.person_id AND r.fiscal_year_id = a.fiscal_year_id
        LEFT JOIN regions k ON k.id = r.kelurahan_id
      WHERE a.fiscal_year_id = ${fy.id} AND a.event_id = ${eventId} ${personId ? sql`AND a.person_id = ${personId}` : sql``}
      ORDER BY p.full_name, a.id`);
    return (res.rows as unknown as Raw[]).map((r) => ({
      id: r.id,
      personId: r.person_id,
      fullName: r.full_name,
      nikMasked: maskId16(r.nik_last4),
      gender: r.gender,
      kelurahanName: r.kel,
      isResident: Boolean(r.is_resident),
      status: r.status,
      isDisplaced: r.is_displaced,
      statusUpdatedAt: new Date(r.status_updated_at).toISOString(),
      rowVersion: r.row_version,
      history: r.history ?? [],
    }));
  }

  private async history(affectedPersonId: string, input: { status: AffectedDto['status']; isDisplaced: boolean; note?: string | null }, actorId: string) {
    await this.dbs.db.insert(affectedStatusHistory).values({
      affectedPersonId,
      status: input.status,
      isDisplaced: input.isDisplaced,
      changedBy: actorId,
      note: input.note ?? null,
    });
  }

  async add(user: SessionUser, year: number, eventId: string, input: AffectedCreateInput): Promise<AffectedDto> {
    const event = await this.events.writable(year, eventId);
    let personId = input.personId ?? null;
    if (personId) {
      const [p] = await this.dbs.db.select({ id: persons.id }).from(persons).where(eq(persons.id, personId)).limit(1);
      if (!p) throw Errors.validation({ personId: 'Orang tidak ditemukan' });
    } else {
      // Korban yang belum tercatat dibuat sebagai orang baru dengan data minimum.
      const identity = { fullName: input.fullName!, gender: input.gender!, birthPlace: input.birthPlace, birthDate: input.birthDate };
      personId = input.nik
        ? (await this.persons.findOrCreateByNik(input.nik, identity, user.id)).person.id
        : (await this.persons.createWithoutNik(identity, input.noNikReason!, user.id)).person.id;
    }
    const [row] = await this.dbs.db
      .insert(affectedPersons)
      .values({ fiscalYearId: event.fiscalYearId, eventId, personId, status: input.status, isDisplaced: input.isDisplaced, createdBy: user.id })
      .onConflictDoNothing()
      .returning();
    if (!row) throw Errors.conflict('Orang ini sudah tercatat sebagai warga terdampak pada kejadian ini');
    await this.history(row.id, input, user.id);
    return (await this.list(year, eventId, personId))[0]!;
  }

  async update(user: SessionUser, year: number, eventId: string, personId: string, input: AffectedUpdateInput): Promise<AffectedDto> {
    await this.events.writable(year, eventId);
    const [current] = await this.dbs.db
      .select()
      .from(affectedPersons)
      .where(and(eq(affectedPersons.eventId, eventId), eq(affectedPersons.personId, personId)))
      .limit(1);
    if (!current) throw Errors.notFound('Warga terdampak tidak ditemukan');
    const [row] = await this.dbs.db
      .update(affectedPersons)
      .set({ status: input.status, isDisplaced: input.isDisplaced, statusUpdatedAt: new Date(), rowVersion: sql`${affectedPersons.rowVersion} + 1` })
      .where(and(eq(affectedPersons.id, current.id), eq(affectedPersons.rowVersion, input.rowVersion)))
      .returning();
    if (!row) throw Errors.staleVersion();
    if (current.status !== input.status || current.isDisplaced !== input.isDisplaced || input.note) await this.history(row.id, input, user.id);
    return (await this.list(year, eventId, personId))[0]!;
  }
}
