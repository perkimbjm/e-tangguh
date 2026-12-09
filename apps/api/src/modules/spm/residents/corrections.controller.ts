import {
  type CorrectionCreateInput,
  type CorrectionResolveInput,
  type SessionUser,
  correctionCreateSchema,
  correctionResolveSchema,
} from '@etangguh/shared';
import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { CorrectionsService } from './corrections.service';

/** Permintaan pembetulan dari warga yang diterima BPBD (Prinsip I). */
@Controller('spm/:fy/corrections')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class CorrectionsController {
  constructor(private readonly svc: CorrectionsService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number) {
    return this.svc.list(fy);
  }

  @Post()
  @Audit('correction.create', 'data_correction')
  create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(correctionCreateSchema)) body: CorrectionCreateInput,
  ) {
    return this.svc.create(user, fy, body);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @Audit('correction.resolve', 'data_correction')
  resolve(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(correctionResolveSchema)) body: CorrectionResolveInput,
  ) {
    return this.svc.resolve(user, fy, id, body);
  }
}
