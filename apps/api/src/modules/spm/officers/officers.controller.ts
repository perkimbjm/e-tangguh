import {
  type OfficerCreateInput,
  type OfficerListQuery,
  type OfficerUpdateInput,
  type SessionUser,
  officerCreateSchema,
  officerListQuerySchema,
  officerUpdateSchema,
} from '@etangguh/shared';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { OfficersService } from './officers.service';

const fromVolunteerSchema = officerUpdateSchema.innerType().omit({ rowVersion: true }).partial({ position: true });

@Controller('spm/:fy/officers')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class OfficersController {
  constructor(private readonly officers: OfficersService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number, @Query(new ZodValidationPipe(officerListQuerySchema)) q: OfficerListQuery) {
    return this.officers.list(fy, q);
  }

  @Post()
  @Audit('officer.create', 'officer_record')
  create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(officerCreateSchema)) body: OfficerCreateInput,
  ) {
    return this.officers.create(user, fy, body);
  }

  @Post('from-volunteer/:volunteerId')
  @Audit('officer.create_from_volunteer', 'officer_record')
  fromVolunteer(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('volunteerId', new ParseUUIDPipe()) volunteerId: string,
    @Body(new ZodValidationPipe(fromVolunteerSchema)) body: Omit<OfficerUpdateInput, 'rowVersion'>,
  ) {
    return this.officers.fromVolunteer(user, fy, volunteerId, body);
  }

  @Patch(':id')
  @Audit('officer.update', 'officer_record')
  update(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(officerUpdateSchema)) body: OfficerUpdateInput,
  ) {
    return this.officers.update(user, fy, id, body);
  }

  @Delete(':id')
  @Audit('officer.delete', 'officer_record')
  remove(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.officers.remove(fy, id);
  }
}
