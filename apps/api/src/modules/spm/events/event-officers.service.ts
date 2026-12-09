import { type EventOfficerDto, type EventOfficerInput, type OfficerPosition, POSITION_LABEL, type SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Errors } from '../../../common/errors/api-exception';
import { DbService } from '../../../db/db.module';
import { eventOfficers, officerRecords } from '../../../db/schema';
import { maskId16 } from '../../persons/nik';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { EventsService } from './events.service';

interface Raw {
  officer_record_id: string;
  full_name: string;
  nik_last4: string | null;
  position: OfficerPosition;
  is_trc_klb: boolean;
  is_trc_pdb: boolean;
  is_ppe: boolean;
  is_ops: boolean;
  post_type: EventOfficerDto['postType'];
  post_kecamatan_id: string | null;
  kec: string | null;
  post_kelurahan_id: string | null;
  kel: string | null;
}

/** Petugas aktif per kejadian: dipilih dari daftar petugas tahun yang sama. */
@Injectable()
export class EventOfficersService {
  constructor(
    private readonly dbs: DbService,
    private readonly years: FiscalYearsService,
    private readonly events: EventsService,
    private readonly regions: RegionsRepository,
  ) {}

  async list(year: number, eventId: string, officerId?: string): Promise<EventOfficerDto[]> {
    const fy = await this.years.get(year);
    const res = await this.dbs.db.execute(sql`
      SELECT eo.officer_record_id, p.full_name, p.nik_last4, o.position, eo.is_trc_klb, eo.is_trc_pdb, eo.is_ppe, eo.is_ops,
        eo.post_type, eo.post_kecamatan_id, kc.name AS kec, eo.post_kelurahan_id, kl.name AS kel
      FROM event_officers eo
        JOIN officer_records o ON o.id = eo.officer_record_id
        JOIN persons p ON p.id = o.person_id
        LEFT JOIN regions kc ON kc.id = eo.post_kecamatan_id
        LEFT JOIN regions kl ON kl.id = eo.post_kelurahan_id
      WHERE eo.fiscal_year_id = ${fy.id} AND eo.event_id = ${eventId} ${officerId ? sql`AND eo.officer_record_id = ${officerId}` : sql``}
      ORDER BY p.full_name, eo.id`);
    return (res.rows as unknown as Raw[]).map((r) => ({
      officerRecordId: r.officer_record_id,
      fullName: r.full_name,
      nikMasked: maskId16(r.nik_last4),
      position: POSITION_LABEL[r.position],
      isTrcKlb: r.is_trc_klb,
      isTrcPdb: r.is_trc_pdb,
      isPpe: r.is_ppe,
      isOps: r.is_ops,
      postType: r.post_type,
      postKecamatanId: r.post_kecamatan_id,
      postKecamatanName: r.kec,
      postKelurahanId: r.post_kelurahan_id,
      postKelurahanName: r.kel,
    }));
  }

  /** Tambah atau ubah penugasan (PUT idempoten). Kecamatan pos diisi otomatis dari kelurahan pos. */
  async put(user: SessionUser, year: number, eventId: string, officerId: string, input: EventOfficerInput): Promise<EventOfficerDto> {
    const event = await this.events.writable(year, eventId);
    const [officer] = await this.dbs.db
      .select({ id: officerRecords.id })
      .from(officerRecords)
      .where(and(eq(officerRecords.id, officerId), eq(officerRecords.fiscalYearId, event.fiscalYearId)))
      .limit(1);
    if (!officer) throw Errors.validation({ officerId: 'Petugas tidak ada pada daftar petugas tahun ini' });
    let kecamatanId = input.postKecamatanId ?? null;
    if (input.postKelurahanId) {
      const kel = await this.regions.findById(input.postKelurahanId);
      if (!kel || kel.level !== 'kelurahan') throw Errors.validation({ postKelurahanId: 'Kelurahan tidak ditemukan' });
      kecamatanId = kel.parentId;
    } else if (kecamatanId) {
      const kec = await this.regions.findById(kecamatanId);
      if (!kec || kec.level !== 'kecamatan') throw Errors.validation({ postKecamatanId: 'Kecamatan tidak ditemukan' });
    }
    const values = {
      isTrcKlb: input.isTrcKlb,
      isTrcPdb: input.isTrcPdb,
      isPpe: input.isPpe,
      isOps: input.isOps,
      postType: input.postType ?? null,
      postKecamatanId: input.postType ? kecamatanId : null,
      postKelurahanId: input.postType ? (input.postKelurahanId ?? null) : null,
    };
    await this.dbs.db
      .insert(eventOfficers)
      .values({ ...values, fiscalYearId: event.fiscalYearId, eventId, officerRecordId: officerId, createdBy: user.id })
      .onConflictDoUpdate({
        target: [eventOfficers.eventId, eventOfficers.officerRecordId],
        set: { ...values, rowVersion: sql`${eventOfficers.rowVersion} + 1`, updatedAt: new Date() },
      });
    return (await this.list(year, eventId, officerId))[0]!;
  }

  async remove(year: number, eventId: string, officerId: string): Promise<{ officerRecordId: string }> {
    await this.events.writable(year, eventId);
    const res = await this.dbs.db
      .delete(eventOfficers)
      .where(and(eq(eventOfficers.eventId, eventId), eq(eventOfficers.officerRecordId, officerId)))
      .returning({ id: eventOfficers.id });
    if (res.length === 0) throw Errors.notFound('Petugas aktif tidak ditemukan');
    return { officerRecordId: officerId };
  }
}
