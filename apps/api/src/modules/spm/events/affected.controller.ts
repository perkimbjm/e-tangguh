import { type AffectedCreateInput, type AffectedUpdateInput, type SessionUser, affectedCreateSchema, affectedUpdateSchema } from '@etangguh/shared';
import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { AffectedService } from './affected.service';

@Controller('spm/:fy/events/:id/affected')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class AffectedController {
  constructor(private readonly affected: AffectedService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.affected.list(fy, id);
  }

  @Post()
  @Audit('affected.create', 'affected_person')
  add(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(affectedCreateSchema)) body: AffectedCreateInput,
  ) {
    return this.affected.add(user, fy, id, body);
  }

  @Patch(':personId')
  @Audit('affected.update', 'affected_person')
  update(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('personId', new ParseUUIDPipe()) personId: string,
    @Body(new ZodValidationPipe(affectedUpdateSchema)) body: AffectedUpdateInput,
  ) {
    return this.affected.update(user, fy, id, personId, body);
  }
}
