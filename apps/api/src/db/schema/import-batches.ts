import type { RegionChoice } from '@etangguh/shared';
import { integer, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, bytea } from './_types';
import { importStatusEnum } from './enums';
import { files } from './files';
import { fiscalYears } from './fiscal-years';
import { regions } from './regions';
import { users } from './users';

export const importBatches = pgTable(
  'import_batches',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    formCode: text('form_code').notNull(),
    kelurahanId: uuid('kelurahan_id').references(() => regions.id),
    fileId: uuid('file_id').references(() => files.id),
    fileSha256: bytea('file_sha256').notNull(),
    status: importStatusEnum('status').notNull().default('divalidasi'),
    rowsTotal: integer('rows_total').notNull().default(0),
    rowsNew: integer('rows_new').notNull().default(0),
    rowsChanged: integer('rows_changed').notNull().default(0),
    rowsUnchanged: integer('rows_unchanged').notNull().default(0),
    rowsRejected: integer('rows_rejected').notNull().default(0),
    /** Pilihan padanan wilayah per ejaan (0,5 ≤ skor < 0,9). */
    regionChoices: jsonb('region_choices').$type<RegionChoice[]>().notNull().default([]),
    warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
    uploadedBy: uuid('uploaded_by')
      .notNull()
      .references(() => users.id),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  },
  (t) => [
    index('import_batches_fy_idx').on(t.fiscalYearId, t.status),
    index('import_batches_sha_idx').on(t.fileSha256),
  ],
);

export type ImportBatchRow = typeof importBatches.$inferSelect;
