import {
  type ResidentCreateInput,
  type ResidentDeactivateInput,
  type ResidentListQuery,
  type ResidentUpdateInput,
  type SessionUser,
  residentCreateSchema,
  residentDeactivateSchema,
  residentListQuerySchema,
  residentSearchSchema,
  residentUpdateSchema,
} from '@etangguh/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { ResidentsService } from './residents.service';

const SPM_ROLES = ['pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin'] as const;

@Controller('spm/:fy/residents')
@Roles(...SPM_ROLES)
export class ResidentsController {
  constructor(private readonly residents: ResidentsService) {}

  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Query(new ZodValidationPipe(residentListQuerySchema)) q: ResidentListQuery,
  ) {
    return this.residents.list(user, fy, q);
  }

  /** Sama dengan daftar, tetapi filter dikirim di badan agar NIK tidak tercatat di URL. */
  @Post('search')
  @HttpCode(200)
  search(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(residentSearchSchema)) q: ResidentListQuery,
  ) {
    return this.residents.list(user, fy, q);
  }

  /** Rincian memuat NIK/KK utuh: setiap pembukaan tercatat audit (FR-024). */
  @Get(':id')
  @Audit('resident.view_detail', 'resident_record')
  detail(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.residents.detail(user, fy, id);
  }

  @Post()
  @Audit('resident.create', 'resident_record')
  async create(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(residentCreateSchema)) body: ResidentCreateInput,
  ) {
    const res = await this.residents.create(user, fy, body);
    return { id: res.resident.id, ...res };
  }

  @Patch(':id')
  @Audit('resident.update', 'resident_record')
  async update(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(residentUpdateSchema)) body: ResidentUpdateInput,
  ) {
    const res = await this.residents.update(user, fy, id, body);
    return { id, ...res };
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @Audit('resident.deactivate', 'resident_record')
  deactivate(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(residentDeactivateSchema)) body: ResidentDeactivateInput,
  ) {
    return this.residents.deactivate(user, fy, id, body);
  }
}
