import { REGION_LEVELS, regionQuerySchema } from '@etangguh/shared';
import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { ANY_SIGNED_IN, Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RegionsRepository } from './regions.repository';

const matchQuerySchema = z.object({
  name: z.string().trim().min(2).max(100),
  level: z.enum(REGION_LEVELS),
});

@Controller('regions')
export class RegionsController {
  constructor(private readonly repo: RegionsRepository) {}

  @Get()
  @Roles(...ANY_SIGNED_IN)
  list(@Query(new ZodValidationPipe(regionQuerySchema)) q: z.infer<typeof regionQuerySchema>) {
    return this.repo.list(q);
  }

  @Get('match')
  @Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
  match(@Query(new ZodValidationPipe(matchQuerySchema)) q: z.infer<typeof matchQuerySchema>) {
    return this.repo.matchByName(q.name, q.level);
  }
}
