import type { EventDto, EventInput, EventUpdateInput, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import type { DisasterEventRow } from '../../../db/schema';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { EventsRepository, type NewEvent } from './events.repository';

@Injectable()
export class EventsService {
  constructor(
    private readonly repo: EventsRepository,
    private readonly years: FiscalYearsService,
    private readonly regions: RegionsRepository,
  ) {}

  async list(year: number): Promise<EventDto[]> {
    const fy = await this.years.get(year);
    return this.repo.list(fy.id);
  }

  async get(year: number, id: string): Promise<EventDto> {
    const fy = await this.years.get(year);
    const dto = await this.repo.findDto(fy.id, id);
    if (!dto) throw Errors.notFound('Kejadian tidak ditemukan');
    return dto;
  }

  /** Kejadian pada tahun anggaran yang dapat ditulis (dipakai juga oleh warga terdampak dan petugas aktif). */
  async writable(year: number, id: string): Promise<DisasterEventRow> {
    const fy = await this.years.assertWritable(year);
    const e = await this.repo.findById(fy.id, id);
    if (!e) throw Errors.notFound('Kejadian tidak ditemukan');
    return e;
  }

  private async values(input: EventInput): Promise<Omit<NewEvent, 'fiscalYearId'>> {
    if (input.kelurahanId) {
      const r = await this.regions.findById(input.kelurahanId);
      if (!r || r.level !== 'kelurahan') throw Errors.validation({ kelurahanId: 'Kelurahan tidak ditemukan' });
    }
    return {
      name: input.name,
      hazardTypeId: await this.repo.hazardTypeId(input.hazardType),
      occurredAt: new Date(input.occurredAt),
      reportedAt: new Date(input.reportedAt),
      locationText: input.locationText,
      kelurahanId: input.kelurahanId ?? null,
      emergencyDeclaredAt: input.emergencyDeclaredAt ? new Date(input.emergencyDeclaredAt) : null,
    };
  }

  async create(user: SessionUser, year: number, input: EventInput): Promise<EventDto> {
    const fy = await this.years.assertWritable(year);
    const row = await this.repo.insert({ ...(await this.values(input)), fiscalYearId: fy.id, createdBy: user.id });
    await this.repo.setLocation(row.id, input.latitude, input.longitude);
    return (await this.repo.findDto(fy.id, row.id))!;
  }

  async update(year: number, id: string, input: EventUpdateInput): Promise<EventDto> {
    const e = await this.writable(year, id);
    const row = await this.repo.update(id, input.rowVersion, await this.values(input));
    if (!row) throw Errors.staleVersion();
    await this.repo.setLocation(id, input.latitude, input.longitude);
    return (await this.repo.findDto(e.fiscalYearId, id))!;
  }
}
