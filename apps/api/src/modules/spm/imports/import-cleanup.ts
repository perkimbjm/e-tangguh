import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { FilesService } from '../../files/files.service';
import { ImportsRepository } from './imports.repository';

export const RAW_RETENTION_DAYS = 7;
const DAY_MS = 86400_000;

type BatchRef = { id: string; fileId: string | null };

/**
 * Pembersih data mentah impor (Prinsip I, minimisasi). Saat konfirmasi/batal: berkas unggahan
 * terenkripsi dihapus dari penyimpanan (`file_id` dikosongkan, `file_sha256` dipertahankan) dan
 * `import_rows.payload_enc` dikosongkan. Tugas harian membatalkan otomatis impor `divalidasi`
 * berusia lebih dari 7 hari, lalu membersihkan sisa yang mungkin tertinggal.
 */
@Injectable()
export class ImportCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ImportCleanup');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly repo: ImportsRepository,
    private readonly files: FilesService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.run();
    this.timer = setInterval(() => void this.run(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Menghapus berkas unggahan dan nilai baris sebuah impor (dipanggil dalam transaksi pemanggil). */
  async release(batch: BatchRef): Promise<void> {
    await this.repo.scrubBatch(batch.id);
    if (!batch.fileId) return;
    await this.repo.updateBatch(batch.id, { fileId: null });
    await this.files.delete(batch.fileId);
  }

  /** Membatalkan impor terbuka lalu membersihkannya. */
  async cancelAll(batches: BatchRef[]): Promise<number> {
    for (const b of batches) {
      await this.repo.updateBatch(b.id, { status: 'dibatalkan' });
      await this.release(b);
    }
    return batches.length;
  }

  async run(): Promise<number> {
    try {
      const cancelled = await this.cancelAll(await this.repo.staleOpenBatches(RAW_RETENTION_DAYS));
      for (const b of await this.repo.closedWithFile()) await this.release(b);
      await this.repo.scrubClosed();
      if (cancelled > 0) this.logger.log(`${cancelled} impor kedaluwarsa dibatalkan otomatis`);
      return cancelled;
    } catch (err) {
      this.logger.error(`Pembersihan impor gagal: ${err instanceof Error ? err.name : 'galat'}`);
      return 0;
    }
  }
}
