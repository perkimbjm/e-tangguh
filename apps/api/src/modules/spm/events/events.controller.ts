import { type EventInput, type EventUpdateInput, type SessionUser, eventInputSchema, eventUpdateSchema } from '@etangguh/shared';
import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { EventsService } from './events.service';

@Controller('spm/:fy/events')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number) {
    return this.events.list(fy);
  }

  @Get(':id')
  get(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.events.get(fy, id);
  }

  @Post()
  @Audit('event.create', 'disaster_event')
  create(@CurrentUser() user: SessionUser, @Param('fy', ParseIntPipe) fy: number, @Body(new ZodValidationPipe(eventInputSchema)) body: EventInput) {
    return this.events.create(user, fy, body);
  }

  @Patch(':id')
  @Audit('event.update', 'disaster_event')
  update(
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(eventUpdateSchema)) body: EventUpdateInput,
  ) {
    return this.events.update(fy, id, body);
  }
}
