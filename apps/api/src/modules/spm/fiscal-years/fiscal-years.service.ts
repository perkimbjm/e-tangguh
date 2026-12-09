import type {
  CopyForwardSummary,
  CreateFiscalYearInput,
  FiscalYearDto,
  FiscalYearSettingsInput,
  SessionUser,
} from '@etangguh/shared';
import { DEFAULT_AGE_BANDS } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import { DbService } from '../../../db/db.module';
import type { FiscalYearRow } from '../../../db/schema';
import { CopyForwardService } from './copy-forward.service';
import { FiscalYearsRepository } from './fiscal-years.repository';

export function toFiscalYearDto(
  r: FiscalYearRow,
  yearOf: (id: string) => number | null = () => null,
): FiscalYearDto {
  return {
    id: r.id,
    year: r.year,
    status: r.status,
    revisionNo: r.revisionNo,
    ageReferenceDate: r.ageReferenceDate,
    ageBands: r.ageBands,
    finalizedAt: r.finalizedAt ? r.finalizedAt.toISOString() : null,
    revisionReason: r.revisionReason,
    copiedFromYear: r.copiedFromId ? yearOf(r.copiedFromId) : null,
    formSetVersion: r.formSetVersion,
    anonymizedAt: r.anonymizedAt ? r.anonymizedAt.toISOString() : null,
  };
}

@Injectable()
export class FiscalYearsService {
  constructor(
    private readonly repo: FiscalYearsRepository,
    private readonly copyForward: CopyForwardService,
    private readonly dbs: DbService,
  ) {}

  async list(): Promise<FiscalYearDto[]> {
    const rows = await this.repo.list();
    const years = new Map(rows.map((r) => [r.id, r.year]));
    return rows.map((r) => toFiscalYearDto(r, (id) => years.get(id) ?? null));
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

  async create(
    actor: SessionUser,
    input: CreateFiscalYearInput,
  ): Promise<FiscalYearDto & { copied?: CopyForwardSummary }> {
    if (input.copyFrom === undefined) {
      const row = await this.repo.insert({
        year: input.year,
        ageReferenceDate: `${input.year}-12-31`,
        ageBands: DEFAULT_AGE_BANDS,
        createdBy: actor.id,
      });
      if (!row) throw Errors.conflict(`Tahun anggaran ${input.year} sudah ada`);
      return toFiscalYearDto(row);
    }
    if (input.copyFrom === input.year) {
      throw Errors.validation({ copyFrom: 'Tahun sumber tidak boleh sama dengan tahun baru' });
    }
    const source = await this.get(input.copyFrom);
    return this.dbs.transaction(async () => {
      const row = await this.repo.insert({
        year: input.year,
        ageReferenceDate: `${input.year}-12-31`,
        ageBands: source.ageBands,
        copiedFromId: source.id,
        createdBy: actor.id,
      });
      if (!row) throw Errors.conflict(`Tahun anggaran ${input.year} sudah ada`);
      const copied = await this.copyForward.copy(source, row, actor.id);
      // Umur dihitung ulang terhadap tanggal acuan tahun baru (koreksi manual dipertahankan).
      await this.repo.recomputeAgeGroups(row);
      return { ...toFiscalYearDto(row, () => source.year), copied };
    });
  }

  /** Mengunci baris tahun (FOR UPDATE) tanpa memeriksa status; untuk siklus revisi. */
  async lockForCycle(year: number): Promise<FiscalYearRow> {
    const row = await this.repo.lockByYear(year);
    if (!row) throw Errors.notFound(`Tahun anggaran ${year} belum dibuka`);
    return row;
  }

  /** Dipakai siklus finalisasi/revisi (modul SPM). */
  async setCycleState(id: string, values: Partial<FiscalYearRow>): Promise<FiscalYearDto> {
    return toFiscalYearDto(await this.repo.update(id, values));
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
