import { RECAP_FORMS, type RecapFormCode, type SessionUser } from '@etangguh/shared';
import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { RecapService } from './recap.service';

const formPipe = new ZodValidationPipe(z.enum(RECAP_FORMS, { message: 'Formulir rekap tidak dikenal' }));
const query = z.object({ kelurahan: z.string().uuid().optional() }).strict();

@Controller('spm/:fy/recap')
@Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
export class RecapController {
  constructor(private readonly recap: RecapService) {}

  @Get(':formCode')
  table(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('formCode', formPipe) formCode: RecapFormCode,
    @Query(new ZodValidationPipe(query)) q: z.infer<typeof query>,
  ) {
    return this.recap.table(user, fy, formCode, q.kelurahan);
  }

  @Get(':formCode/cells/:cellKey/rows')
  @Audit('recap.drilldown', 'recap_cell')
  drilldown(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('formCode', formPipe) formCode: RecapFormCode,
    @Param('cellKey') cellKey: string,
  ) {
    return this.recap.drilldown(user, fy, formCode, cellKey);
  }
}
