import { type ApproveInput, type ReturnInput, type SessionUser, approveSchema, returnSchema } from '@etangguh/shared';
import { Body, Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { ApprovalService } from './approval.service';

@Controller('spm/:fy/residents')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class ApprovalController {
  constructor(private readonly approval: ApprovalService) {}

  @Post('approve')
  @HttpCode(200)
  @Audit('resident.approve', 'resident_record')
  approve(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(approveSchema)) body: ApproveInput,
  ) {
    return this.approval.approve(user, fy, body);
  }

  @Post('return')
  @HttpCode(200)
  @Audit('resident.return', 'resident_record')
  returnRows(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(returnSchema)) body: ReturnInput,
  ) {
    return this.approval.returnRows(user, fy, body);
  }
}
