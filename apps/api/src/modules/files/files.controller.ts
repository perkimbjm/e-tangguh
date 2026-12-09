import type { SessionUser } from '@etangguh/shared';
import {
  Body,
  Controller,
  Get,
  Param,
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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ANY_SIGNED_IN, Roles } from '../../common/decorators/roles.decorator';
import { Errors } from '../../common/errors/api-exception';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { Audit } from '../audit/audit.decorator';
import { FILE_KINDS, FilesService, MAX_FILE_BYTES } from './files.service';

const uploadSchema = z.object({ kind: z.enum(FILE_KINDS) }).strict();

@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @Roles('pendata_kelurahan', 'operator_bpbd', 'admin_bpbd', 'super_admin')
  @Audit('file.upload', 'file')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  async upload(
    @CurrentUser() user: SessionUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodValidationPipe(uploadSchema)) body: z.infer<typeof uploadSchema>,
  ) {
    if (!file) throw Errors.validation({ file: 'Berkas wajib diunggah' });
    const row = await this.files.store(user, body.kind, file.buffer);
    return { id: row.id, kind: row.kind, mime: row.mime, size: row.size };
  }

  @Get(':id')
  @Roles(...ANY_SIGNED_IN)
  @Audit('file.download', 'file')
  async download(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { row, stream } = await this.files.open(user, id);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(stream, {
      type: row.mime,
      length: row.size,
      disposition: `attachment; filename="${row.id}"`,
    });
  }
}
