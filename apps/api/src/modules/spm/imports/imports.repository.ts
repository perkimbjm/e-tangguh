import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { type ImportBatchRow, type ImportRowRow, fiscalYears, importBatches, importRows } from '../../../db/schema';
import type { ValidatedRow } from './import-validator';

const CHUNK = 1000;

@Injectable()
export class ImportsRepository {
  constructor(private readonly dbs: DbService) {}

  async createBatch(values: typeof importBatches.$inferInsert): Promise<ImportBatchRow> {
    const [row] = await this.dbs.db.insert(importBatches).values(values).returning();
    return row!;
  }

  async findBatch(fiscalYearId: string, id: string): Promise<ImportBatchRow | null> {
    const [row] = await this.dbs.db
      .select()
      .from(importBatches)
      .where(and(eq(importBatches.id, id), eq(importBatches.fiscalYearId, fiscalYearId)))
      .limit(1);
    return row ?? null;
  }

  async lockBatch(id: string): Promise<ImportBatchRow | null> {
    const [row] = await this.dbs.db.select().from(importBatches).where(eq(importBatches.id, id)).for('update').limit(1);
    return row ?? null;
  }

  async updateBatch(id: string, values: Partial<typeof importBatches.$inferInsert>): Promise<ImportBatchRow> {
    const [row] = await this.dbs.db.update(importBatches).set(values).where(eq(importBatches.id, id)).returning();
    return row!;
  }

  async wasConfirmedBefore(sha: Buffer): Promise<boolean> {
    const rows = await this.dbs.db
      .select({ id: importBatches.id })
      .from(importBatches)
      .where(and(eq(importBatches.fileSha256, sha), eq(importBatches.status, 'dikonfirmasi')))
      .limit(1);
    return rows.length > 0;
  }

  /** Menyimpan nilai baris terenkripsi (`payload_enc`); tidak ada nilai sel polos di tabel. */
  async insertRawRows(batchId: string, rows: { rowNumber: number; payloadEnc: Buffer }[]): Promise<void> {
    for (let i = 0; i < rows.length; i += CHUNK) {
      await this.dbs.db.insert(importRows).values(rows.slice(i, i + CHUNK).map((r) => ({ batchId, ...r })));
    }
  }

  listRows(batchId: string): Promise<ImportRowRow[]> {
    return this.dbs.db.select().from(importRows).where(eq(importRows.batchId, batchId)).orderBy(asc(importRows.rowNumber));
  }

  /** Menyimpan hasil validasi secara massal (satu UPDATE per 1.000 baris). */
  async saveResults(batchId: string, results: ValidatedRow[]): Promise<void> {
    for (let i = 0; i < results.length; i += CHUNK) {
      const payload = results.slice(i, i + CHUNK).map((r) => ({
        row_number: r.rowNumber,
        errors: r.errors,
        warnings: r.warnings,
        outcome: r.outcome,
        target_id: r.targetId,
      }));
      await this.dbs.db.execute(sql`
        UPDATE import_rows AS r
        SET errors = v.errors, warnings = v.warnings, outcome = v.outcome, target_id = v.target_id
        FROM jsonb_to_recordset(${JSON.stringify(payload)}::jsonb)
          AS v(row_number int, errors jsonb, warnings jsonb, outcome import_outcome, target_id uuid)
        WHERE r.batch_id = ${batchId} AND r.row_number = v.row_number`);
    }
  }

  /** Mengosongkan nilai baris terenkripsi sebuah berkas. */
  async scrubBatch(batchId: string): Promise<void> {
    await this.dbs.db.update(importRows).set({ payloadEnc: null }).where(eq(importRows.batchId, batchId));
  }

  /**
   * Impor `divalidasi` berusia lebih dari `days` hari pada tahun yang masih dapat diubah:
   * dikembalikan agar dibatalkan (tahun final tidak berisi impor terbuka, lihat finalisasi).
   */
  staleOpenBatches(days: number): Promise<{ id: string; fileId: string | null }[]> {
    const cutoff = new Date(Date.now() - days * 86400_000);
    return this.dbs.db
      .select({ id: importBatches.id, fileId: importBatches.fileId })
      .from(importBatches)
      .innerJoin(fiscalYears, eq(fiscalYears.id, importBatches.fiscalYearId))
      .where(and(eq(importBatches.status, 'divalidasi'), lt(importBatches.createdAt, cutoff), inArray(fiscalYears.status, ['terbuka', 'revisi'])));
  }

  /** Impor terbuka sebuah tahun (dibatalkan sebelum finalisasi). */
  openBatchesOfYear(fiscalYearId: string): Promise<{ id: string; fileId: string | null }[]> {
    return this.dbs.db
      .select({ id: importBatches.id, fileId: importBatches.fileId })
      .from(importBatches)
      .where(and(eq(importBatches.fiscalYearId, fiscalYearId), eq(importBatches.status, 'divalidasi')));
  }

  /** Jaring pengaman: baris dengan payload pada berkas yang sudah tidak terbuka. */
  async scrubClosed(): Promise<number> {
    const res = await this.dbs.db.execute(sql`
      UPDATE import_rows SET payload_enc = NULL
      WHERE payload_enc IS NOT NULL
        AND batch_id IN (SELECT id FROM import_batches WHERE status <> 'divalidasi')`);
    return res.rowCount ?? 0;
  }

  /** Berkas unggahan yang masih tersimpan pada impor yang sudah ditutup (jaring pengaman). */
  closedWithFile(): Promise<{ id: string; fileId: string | null }[]> {
    return this.dbs.db
      .select({ id: importBatches.id, fileId: importBatches.fileId })
      .from(importBatches)
      .innerJoin(fiscalYears, eq(fiscalYears.id, importBatches.fiscalYearId))
      .where(and(isNotNull(importBatches.fileId), sql`${importBatches.status} <> 'divalidasi'`, inArray(fiscalYears.status, ['terbuka', 'revisi'])));
  }
}
