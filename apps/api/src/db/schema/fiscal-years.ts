import { type AgeBands, DEFAULT_AGE_BANDS } from '@etangguh/shared';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  date,
  text,
  jsonb,
  pgTable,
  smallint,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { fiscalYearStatusEnum } from './enums';
import { users } from './users';

export const fiscalYears = pgTable(
  'fiscal_years',
  {
    ...baseColumns(),
    year: smallint('year').notNull().unique(),
    status: fiscalYearStatusEnum('status').notNull().default('terbuka'),
    revisionNo: smallint('revision_no').notNull().default(0),
    ageReferenceDate: date('age_reference_date').notNull(),
    ageBands: jsonb('age_bands').$type<AgeBands>().notNull().default(DEFAULT_AGE_BANDS),
    copiedFromId: uuid('copied_from_id').references((): AnyPgColumn => fiscalYears.id),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
    finalizedBy: uuid('finalized_by').references(() => users.id),
    /** Alasan revisi yang sedang berjalan; disalin ke cuplikan saat difinalkan kembali. */
    revisionReason: text('revision_reason'),
  },
  (t) => [
    check('fiscal_years_year_range', sql`${t.year} BETWEEN 2020 AND 2100`),
    check('fiscal_years_revision_nonneg', sql`${t.revisionNo} >= 0`),
  ],
);

export type FiscalYearRow = typeof fiscalYears.$inferSelect;
