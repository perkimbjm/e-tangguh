import type { SessionUser } from '@etangguh/shared';
import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { CompletenessService } from './completeness.service';

const query = z.object({ kelurahan: z.string().uuid().optional() }).strict();

@Controller('spm/:fy/completeness')
export class CompletenessController {
  constructor(private readonly svc: CompletenessService) {}

  @Get()
  @Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
  summary(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Query(new ZodValidationPipe(query)) q: z.infer<typeof query>,
  ) {
    return this.svc.summary(user, fy, q.kelurahan);
  }
}
