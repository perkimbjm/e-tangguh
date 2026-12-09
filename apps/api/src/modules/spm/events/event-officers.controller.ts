import { type EventOfficerInput, type SessionUser, eventOfficerInputSchema } from '@etangguh/shared';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Put } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { EventOfficersService } from './event-officers.service';

@Controller('spm/:fy/events/:id/officers')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class EventOfficersController {
  constructor(private readonly officers: EventOfficersService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.officers.list(fy, id);
  }

  @Put(':officerId')
  @Audit('event_officer.put', 'event_officer')
  put(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('officerId', new ParseUUIDPipe()) officerId: string,
    @Body(new ZodValidationPipe(eventOfficerInputSchema)) body: EventOfficerInput,
  ) {
    return this.officers.put(user, fy, id, officerId, body);
  }

  @Delete(':officerId')
  @Audit('event_officer.delete', 'event_officer')
  remove(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string, @Param('officerId', new ParseUUIDPipe()) officerId: string) {
    return this.officers.remove(fy, id, officerId);
  }
}
