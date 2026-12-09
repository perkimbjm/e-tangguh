import {
  type CreateFiscalYearInput,
  type FiscalYearSettingsInput,
  type SessionUser,
  createFiscalYearSchema,
  fiscalYearSettingsSchema,
} from '@etangguh/shared';
import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { FiscalYearsService } from './fiscal-years.service';

@Controller('spm/fiscal-years')
export class FiscalYearsController {
  constructor(private readonly years: FiscalYearsService) {}

  @Get()
  @Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
  list() {
    return this.years.list();
  }

  @Post()
  @Roles('admin_bpbd', 'super_admin')
  @Audit('fiscal_year.create', 'fiscal_year')
  create(
    @CurrentUser() actor: SessionUser,
    @Body(new ZodValidationPipe(createFiscalYearSchema)) body: CreateFiscalYearInput,
  ) {
    return this.years.create(actor, body);
  }

  @Patch(':fy/settings')
  @Roles('admin_bpbd', 'super_admin')
  @Audit('fiscal_year.update_settings', 'fiscal_year')
  updateSettings(
    @Param('fy', ParseIntPipe) fy: number,
    @Body(new ZodValidationPipe(fiscalYearSettingsSchema)) body: FiscalYearSettingsInput,
  ) {
    return this.years.updateSettings(fy, body);
  }
}
