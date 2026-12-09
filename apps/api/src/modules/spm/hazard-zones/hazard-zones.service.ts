import { type HazardZoneDto, type HazardZoneInput, type SessionUser, toMask } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { HazardZonesRepository } from './hazard-zones.repository';

@Injectable()
export class HazardZonesService {
  constructor(
    private readonly repo: HazardZonesRepository,
    private readonly years: FiscalYearsService,
    private readonly regions: RegionsRepository,
  ) {}

  async list(user: SessionUser, year: number, kelurahanId?: string): Promise<HazardZoneDto[]> {
    const fy = await this.years.get(year);
    return this.repo.list(fy.id, KelurahanScope.resolve(user, kelurahanId));
  }

  private async assertKelurahan(id: string): Promise<void> {
    const r = await this.regions.findById(id);
    if (!r || r.level !== 'kelurahan') throw Errors.validation({ kelurahanId: 'Kelurahan tidak ditemukan' });
  }

  async create(actor: SessionUser, year: number, input: HazardZoneInput) {
    const fy = await this.years.assertWritable(year);
    await this.assertKelurahan(input.kelurahanId);
    const row = await this.repo.insert({
      fiscalYearId: fy.id,
      kelurahanId: input.kelurahanId,
      rw: input.rw,
      rt: input.rt,
      hazardMask: toMask(input.hazards),
      basis: input.basis,
      basisRef: input.basisRef,
      createdBy: actor.id,
    });
    if (!row) throw Errors.conflict('Kawasan untuk RT/RW ini sudah ditetapkan');
    return row;
  }

  async update(year: number, id: string, input: HazardZoneInput) {
    const fy = await this.years.assertWritable(year);
    const existing = await this.repo.findById(fy.id, id);
    if (!existing) throw Errors.notFound('Kawasan rawan tidak ditemukan');
    await this.assertKelurahan(input.kelurahanId);
    // Mengubah jenis bencana kawasan tidak menimpa koreksi per warga yang sudah ada.
    return this.repo.update(id, {
      kelurahanId: input.kelurahanId,
      rw: input.rw,
      rt: input.rt,
      hazardMask: toMask(input.hazards),
      basis: input.basis,
      basisRef: input.basisRef,
    });
  }

  async remove(year: number, id: string): Promise<{ id: string }> {
    const fy = await this.years.assertWritable(year);
    const existing = await this.repo.findById(fy.id, id);
    if (!existing) throw Errors.notFound('Kawasan rawan tidak ditemukan');
    if (await this.repo.isUsed(id)) {
      throw Errors.conflict('Kawasan masih dipakai data warga; pindahkan warganya ke kawasan lain dulu');
    }
    await this.repo.delete(id);
    return { id };
  }
}
