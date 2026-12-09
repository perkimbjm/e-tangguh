import type { RowError } from '@etangguh/shared';
import { index, integer, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { bytea } from './_types';
import { importOutcomeEnum } from './enums';
import { importBatches } from './import-batches';

/**
 * Baris unggahan. Nilai sel hanya di `payload_enc` (terenkripsi FieldCipher) dan dikosongkan saat
 * konfirmasi/batal; berkas yang tidak ditindaklanjuti dibatalkan otomatis setelah 7 hari.
 * `errors` hanya memuat `{column, code, message}` tanpa nilai sel.
 */
export const importRows = pgTable(
  'import_rows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    payloadEnc: bytea('payload_enc'),
    errors: jsonb('errors').$type<RowError[]>().notNull().default([]),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    outcome: importOutcomeEnum('outcome'),
    targetId: uuid('target_id'),
  },
  (t) => [index('import_rows_batch_idx').on(t.batchId, t.rowNumber)],
);

export type ImportRowRow = typeof importRows.$inferSelect;
