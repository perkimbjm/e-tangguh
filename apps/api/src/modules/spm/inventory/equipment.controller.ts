import {
  type EquipmentInput,
  type EquipmentUpdateInput,
  type SessionUser,
  equipmentInputSchema,
  equipmentUpdateSchema,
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

@Controller('spm/:fy/equipment')
@Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
export class EquipmentController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@Param('fy', ParseIntPipe) fy: number) {
    return this.inventory.list('equipment', fy);
  }

  @Post()
  @Audit('equipment.create', 'equipment')
  create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(equipmentInputSchema)) body: EquipmentInput,
  ) {
    return this.inventory.create('equipment', user, fy, body);
  }

  @Patch(':id')
  @Audit('equipment.update', 'equipment')
  update(
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(equipmentUpdateSchema)) body: EquipmentUpdateInput,
  ) {
    return this.inventory.update('equipment', fy, id, body);
  }

  @Delete(':id')
  @Audit('equipment.delete', 'equipment')
  remove(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventory.remove('equipment', fy, id);
  }
}
