import {
  type ImportFormCode,
  type RegionMappingInput,
  type SessionUser,
  importUploadSchema,
  regionMappingSchema,
} from '@etangguh/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { Errors } from '../../../common/errors/api-exception';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { Audit } from '../../audit/audit.decorator';
import { buildErrorReport } from './error-report';
import { ImportsService } from './imports.service';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('spm/:fy/imports')
@Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Post()
  @Audit('import.upload', 'import_batch')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  upload(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodValidationPipe(importUploadSchema)) body: z.infer<typeof importUploadSchema>,
  ) {
    if (!file) throw Errors.validation({ file: 'Berkas .xlsx wajib diunggah' });
    // Tanda tangan ZIP (xlsx) diperiksa dari isi, bukan dari nama berkas.
    if (file.buffer.subarray(0, 4).toString('hex') !== '504b0304') {
      throw Errors.validation({ file: 'Berkas harus berformat .xlsx' });
    }
    return this.imports.upload(user, fy, body.formCode as ImportFormCode, file.buffer, body.sheetName);
  }

  @Get(':id')
  get(@CurrentUser() user: SessionUser, @Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.imports.get(user, fy, id);
  }

  @Get(':id/errors.xlsx')
  @Audit('import.errors_download', 'import_batch')
  async errors(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const rows = await this.imports.rejectedRows(user, fy, id);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(await buildErrorReport(rows), {
      type: XLSX_MIME,
      disposition: `attachment; filename="galat-impor-${id}.xlsx"`,
    });
  }

  @Post(':id/region-mapping')
  @HttpCode(200)
  mapRegions(
    @CurrentUser() user: SessionUser,
    @Param('fy', ParseIntPipe) fy: number,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(regionMappingSchema)) body: RegionMappingInput,
  ) {
    return this.imports.mapRegions(user, fy, id, body);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Audit('import.confirm', 'import_batch')
  confirm(@CurrentUser() user: SessionUser, @Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.imports.confirm(user, fy, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Audit('import.cancel', 'import_batch')
  cancel(@CurrentUser() user: SessionUser, @Param('fy', ParseIntPipe) fy: number, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.imports.cancel(user, fy, id);
  }
}
