import { FORM_DEFINITIONS, IMPORT_FORMS, type SessionUser } from '@etangguh/shared';
import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { Errors } from '../../../common/errors/api-exception';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsRepository } from '../fiscal-years/fiscal-years.repository';
import { HazardZonesRepository } from '../hazard-zones/hazard-zones.repository';
import { buildTemplate } from './template-builder';

@Controller('spm/templates')
@Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
export class TemplatesController {
  constructor(
    private readonly regions: RegionsRepository,
    private readonly years: FiscalYearsRepository,
    private readonly zones: HazardZonesRepository,
  ) {}

  @Get(':formCode')
  async get(
    @CurrentUser() user: SessionUser,
    @Param('formCode') formCode: string,
    @Query('fy') fyParam: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    if (!(IMPORT_FORMS as readonly string[]).includes(formCode)) throw Errors.notFound('Formulir tidak dikenal');
    const form = FORM_DEFINITIONS[formCode]!;
    const [kels, kecs] = await Promise.all([
      this.regions.list({ level: 'kelurahan' }),
      this.regions.list({ level: 'kecamatan' }),
    ]);
    const kecName = new Map(kecs.map((k) => [k.id, k.name]));
    const scope = KelurahanScope.resolve(user, undefined);
    const kelurahan = kels
      .filter((k) => !scope || k.id === scope)
      .map((k) => ({ name: k.name, kecamatan: (k.parentId && kecName.get(k.parentId)) || '' }));
    const fy = fyParam && /^\d{4}$/.test(fyParam) ? await this.years.findByYear(Number(fyParam)) : null;
    const zones = fy ? await this.zones.list(fy.id, scope) : [];
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(await buildTemplate(form, { kelurahan, zones }), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="templat-${formCode}.xlsx"`,
    });
  }
}
