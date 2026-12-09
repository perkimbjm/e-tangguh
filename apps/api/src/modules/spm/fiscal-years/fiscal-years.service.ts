import type {
  CreateFiscalYearInput,
  FiscalYearDto,
  FiscalYearSettingsInput,
  SessionUser,
} from '@etangguh/shared';
import { DEFAULT_AGE_BANDS } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import type { FiscalYearRow } from '../../../db/schema';
import { FiscalYearsRepository } from './fiscal-years.repository';

export function toFiscalYearDto(r: FiscalYearRow): FiscalYearDto {
  return {
    id: r.id,
    year: r.year,
    status: r.status,
    revisionNo: r.revisionNo,
    ageReferenceDate: r.ageReferenceDate,
    ageBands: r.ageBands,
    finalizedAt: r.finalizedAt ? r.finalizedAt.toISOString() : null,
  };
}

@Injectable()
export class FiscalYearsService {
  constructor(private readonly repo: FiscalYearsRepository) {}

  async list(): Promise<FiscalYearDto[]> {
    return (await this.repo.list()).map(toFiscalYearDto);
  }

  async get(year: number): Promise<FiscalYearRow> {
    const row = await this.repo.findByYear(year);
    if (!row) throw Errors.notFound(`Tahun anggaran ${year} belum dibuka`);
    return row;
  }

  /**
   * Memastikan tahun dapat ditulis: ada dan tidak berstatus `final` (423). Di dalam transaksi,
   * baris tahun dikunci FOR UPDATE sehingga finalisasi bersamaan menunggu. Pemicu basis data
   * `spm_year_lock_trigger` menjadi lapis kedua.
   */
  async assertWritable(year: number): Promise<FiscalYearRow> {
    const row = await this.repo.lockByYear(year);
    if (!row) throw Errors.notFound(`Tahun anggaran ${year} belum dibuka`);
    if (row.status === 'final') throw Errors.yearLocked(year);
    return row;
  }

  async create(actor: SessionUser, input: CreateFiscalYearInput): Promise<FiscalYearDto> {
    if (input.copyFrom !== undefined) {
      // Salin maju dikerjakan pada US6 (T119).
      throw Errors.notImplemented('Salin maju tahun anggaran belum tersedia');
    }
    const row = await this.repo.insert({
      year: input.year,
      ageReferenceDate: `${input.year}-12-31`,
      ageBands: DEFAULT_AGE_BANDS,
      createdBy: actor.id,
    });
    if (!row) throw Errors.conflict(`Tahun anggaran ${input.year} sudah ada`);
    return toFiscalYearDto(row);
  }

  async updateSettings(year: number, input: FiscalYearSettingsInput): Promise<FiscalYearDto> {
    const row = await this.assertWritable(year);
    const updated = await this.repo.update(row.id, {
      ...(input.ageReferenceDate ? { ageReferenceDate: input.ageReferenceDate } : {}),
      ...(input.ageBands ? { ageBands: input.ageBands } : {}),
    });
    if (input.ageReferenceDate || input.ageBands) await this.repo.recomputeAgeGroups(updated);
    return toFiscalYearDto(updated);
  }
}
