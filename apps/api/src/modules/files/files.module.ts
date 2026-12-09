import { Module } from '@nestjs/common';
import { ENV, type Env } from '../../config/env';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { LocalFileStorage } from './local-storage';
import { FILE_STORAGE } from './storage.interface';

@Module({
  controllers: [FilesController],
  providers: [
    FilesService,
    { provide: FILE_STORAGE, inject: [ENV], useFactory: (env: Env) => new LocalFileStorage(env.FILE_STORAGE_DIR) },
  ],
  exports: [FilesService],
})
export class FilesModule {}
