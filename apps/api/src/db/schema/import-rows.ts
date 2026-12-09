import type { RowError } from '@etangguh/shared';
import { index, integer, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { importOutcomeEnum } from './enums';
import { importBatches } from './import-batches';

/**
 * Baris unggahan. `raw` dan `normalized` dapat memuat NIK/KK: dibersihkan saat konfirmasi,
 * pembatalan, atau paling lambat 7 hari (import-cleanup).
 */
export const importRows = pgTable(
  'import_rows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    raw: jsonb('raw').$type<Record<string, unknown> | null>(),
    normalized: jsonb('normalized').$type<Record<string, unknown> | null>(),
    errors: jsonb('errors').$type<RowError[]>().notNull().default([]),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    outcome: importOutcomeEnum('outcome'),
    targetId: uuid('target_id'),
  },
  (t) => [index('import_rows_batch_idx').on(t.batchId, t.rowNumber)],
);

export type ImportRowRow = typeof importRows.$inferSelect;
