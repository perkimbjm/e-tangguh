import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ImportsRepository } from './imports.repository';

export const RAW_RETENTION_DAYS = 7;
const DAY_MS = 86400_000;

/**
 * Pembersih data mentah impor (Prinsip I, minimisasi): NIK/KK pada `import_rows` dihapus saat
 * konfirmasi/batal (ImportsService) dan, sebagai jaring pengaman, setiap hari untuk berkas
 * berusia lebih dari 7 hari.
 */
@Injectable()
export class ImportCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ImportCleanup');
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly repo: ImportsRepository) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.run();
    this.timer = setInterval(() => void this.run(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<number> {
    try {
      const n = await this.repo.scrubOlderThan(RAW_RETENTION_DAYS);
      if (n > 0) this.logger.log(`Data mentah ${n} baris impor lama dihapus`);
      return n;
    } catch (err) {
      this.logger.error(`Pembersihan impor gagal: ${err instanceof Error ? err.name : 'galat'}`);
      return 0;
    }
  }
}
