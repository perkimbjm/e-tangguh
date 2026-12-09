import type { ApproveInput, ReturnInput, SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { ResidentsRepository } from './residents.repository';

/** Persetujuan BPBD atas data kelurahan (FR-028): hanya baris `menunggu` yang berubah. */
@Injectable()
export class ApprovalService {
  constructor(
    private readonly repo: ResidentsRepository,
    private readonly years: FiscalYearsService,
  ) {}

  async approve(user: SessionUser, year: number, input: ApproveInput): Promise<{ updated: number }> {
    const fy = await this.years.assertWritable(year);
    return { updated: await this.repo.setApproval(fy.id, input, 'disetujui', user.id, null) };
  }

  async returnRows(user: SessionUser, year: number, input: ReturnInput): Promise<{ updated: number }> {
    const fy = await this.years.assertWritable(year);
    const { note, ...where } = input;
    return { updated: await this.repo.setApproval(fy.id, where, 'dikembalikan', user.id, note) };
  }
}
