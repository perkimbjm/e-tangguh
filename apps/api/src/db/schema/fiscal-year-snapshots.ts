import { jsonb, pgTable, smallint, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { bytea } from './_types';
import { files } from './files';
import { fiscalYears } from './fiscal-years';
import { users } from './users';

/**
 * Arsip setiap finalisasi (hanya-tambah; pemicu menolak UPDATE/DELETE). Revisi 0 = final pertama;
 * `reason` wajib untuk revisi ≥ 1. `sha256` = sidik ZIP seluruh ekspor.
 */
export const fiscalYearSnapshots = pgTable(
  'fiscal_year_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    revisionNo: smallint('revision_no').notNull(),
    reason: text('reason'),
    recapJson: jsonb('recap_json').notNull(),
    archiveFileId: uuid('archive_file_id')
      .notNull()
      .references(() => files.id),
    sha256: bytea('sha256').notNull(),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('fiscal_year_snapshots_fy_rev_uq').on(t.fiscalYearId, t.revisionNo)],
);

export type FiscalYearSnapshotRow = typeof fiscalYearSnapshots.$inferSelect;
