import { type RevisionInput, type SessionUser, revisionSchema } from '@etangguh/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator';
import { Roles } from '../../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../../audit/audit.decorator';
import { FiscalYearCycleService } from './fiscal-year-cycle.service';

/** Finalisasi, revisi, dan arsip tahun anggaran (US6). Didaftarkan di SpmModule karena memakai ekspor dan rekap. */
@Controller('spm/fiscal-years/:fy')
export class FiscalYearCycleController {
  constructor(private readonly cycle: FiscalYearCycleService) {}

  @Post('finalize')
  @HttpCode(200)
  @Roles('admin_bpbd', 'super_admin')
  @Audit('fiscal_year.finalize', 'fiscal_year')
  finalize(@CurrentUser() actor: SessionUser, @Param('fy', ParseIntPipe) fy: number) {
    return this.cycle.finalize(actor, fy);
  }

  @Post('revisions')
  @Roles('admin_bpbd', 'super_admin')
  @Audit('fiscal_year.open_revision', 'fiscal_year')
  openRevision(
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(revisionSchema)) body: RevisionInput,
  ) {
    return this.cycle.openRevision(fy, body.reason);
  }

  @Get('snapshots')
  @Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
  snapshots(@Param('fy', ParseIntPipe) fy: number) {
    return this.cycle.snapshots(fy);
  }

  @Get('snapshots/:rev/archive')
  @Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
  @Audit('fiscal_year.download_archive', 'fiscal_year_snapshot')
  async archive(
    @Param('fy', ParseIntPipe) fy: number,
    @Param('rev', ParseIntPipe) rev: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const a = await this.cycle.archive(fy, rev);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(a.stream, {
      type: 'application/zip',
      disposition: `attachment; filename="${a.filename}"`,
    });
  }
}
