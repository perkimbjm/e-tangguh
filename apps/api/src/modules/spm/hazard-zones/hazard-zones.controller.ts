import { type HazardZoneInput, type SessionUser, hazardZoneInputSchema } from '@etangguh/shared';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { HazardZonesService } from './hazard-zones.service';

const listQuery = z.object({ kelurahan: z.string().uuid().optional() }).strict();

@Controller('spm/:fy/hazard-zones')
export class HazardZonesController {
  constructor(private readonly zones: HazardZonesService) {}

  @Get()
  @Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
  list(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Query(new ZodValidationPipe(listQuery)) q: z.infer<typeof listQuery>,
  ) {
    return this.zones.list(user, fy, q.kelurahan);
  }

  @Post()
  @Roles('admin_bpbd', 'super_admin')
  @Audit('hazard_zone.create', 'hazard_zone')
  create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(hazardZoneInputSchema)) body: HazardZoneInput,
  ) {
    return this.zones.create(user, fy, body);
  }

  @Patch(':id')
  @Roles('admin_bpbd', 'super_admin')
  @Audit('hazard_zone.update', 'hazard_zone')
  update(
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(hazardZoneInputSchema)) body: HazardZoneInput,
  ) {
    return this.zones.update(fy, id, body);
  }

  @Delete(':id')
  @Roles('admin_bpbd', 'super_admin')
  @Audit('hazard_zone.delete', 'hazard_zone')
  remove(@Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.zones.remove(fy, id);
  }
}
