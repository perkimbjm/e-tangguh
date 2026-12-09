import {
  type LogisticsInput,
  type LogisticsUpdateInput,
  type SessionUser,
  logisticsInputSchema,
  logisticsUpdateSchema,
} from '@etangguh/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { InventoryService } from './inventory.service';

@Controller('spm/:fy/logistics')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class LogisticsController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number) {
    return this.inventory.list('logistics', fy);
  }

  @Post()
  @Audit('logistics.create', 'logistics_stock')
  create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(logisticsInputSchema)) body: LogisticsInput,
  ) {
    return this.inventory.create('logistics', user, fy, body);
  }

  @Patch(':id')
  @Audit('logistics.update', 'logistics_stock')
  update(
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(logisticsUpdateSchema)) body: LogisticsUpdateInput,
  ) {
    return this.inventory.update('logistics', fy, id, body);
  }

  @Delete(':id')
  @Audit('logistics.delete', 'logistics_stock')
  remove(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventory.remove('logistics', fy, id);
  }
}
