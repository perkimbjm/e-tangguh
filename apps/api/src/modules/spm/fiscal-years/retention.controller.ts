import type { SessionUser } from '@etangguh/shared';
import { Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { Audit } from '../../audit/audit.decorator';
import { RetentionService } from './retention.service';

/** Masa simpan dan anonimisasi tahun anggaran (US6, T135). */
@Controller('spm/fiscal-years/:fy')
export class RetentionController {
  constructor(private readonly retention: RetentionService) {}

  @Get('retention')
  @Roles('admin_bpbd', 'super_admin')
  status(@Param('fy', ParseIntPipe) fy: number) {
    return this.retention.status(fy);
  }

  @Post('anonymize')
  @HttpCode(200)
  @Roles('super_admin')
  @Audit('fiscal_year.anonymize', 'fiscal_year')
  anonymize(@CurrentUser() actor: SessionUser, @Param('fy', ParseIntPipe) fy: number) {
    return this.retention.anonymize(actor, fy);
  }
}
