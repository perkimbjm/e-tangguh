import type { SessionUser } from '@etangguh/shared';
import { Controller, Get, Param, ParseIntPipe, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { type ExportFile, ExportsService } from './exports.service';

const query = z
  .object({
    format: z.enum(['xlsx', 'pdf']).default('xlsx'),
    kelurahan: z.string().uuid().optional(),
    event: z.string().uuid().optional(),
  })
  .strict();

function send(res: Response, f: ExportFile): StreamableFile {
  res.setHeader('Cache-Control', 'private, no-store');
  return new StreamableFile(f.body, {
    type: f.contentType,
    disposition: `attachment; filename="${f.filename}"`,
  });
}

@Controller('spm/:fy/forms')
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('export-all')
  @Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
  @Audit('form.export_all', 'form_export')
  async exportAll(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    return send(res, await this.exports.exportAll(user, fy));
  }

  @Get(':formCode/export')
  // Ekspor hanya peran BPBD (R14); pendata kelurahan ditolak 403.
  @Roles('operator_bpbd', 'admin_bpbd', 'super_admin')
  @Audit('form.export', 'form_export')
  async exportForm(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('formCode') formCode: string,
    @Query(new ZodValidationPipe(query)) q: z.infer<typeof query>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return send(
      res,
      await this.exports.exportForm(user, fy, formCode, q.format, {
        kelurahanId: q.kelurahan,
        eventId: q.event,
      }),
    );
  }
}
