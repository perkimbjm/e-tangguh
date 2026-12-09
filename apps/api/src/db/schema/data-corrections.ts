import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { correctionStatusEnum } from './enums';
import { fiscalYears } from './fiscal-years';
import { persons } from './persons';
import { users } from './users';

/** Jalur pembetulan data warga melalui BPBD (Prinsip I). */
export const dataCorrections = pgTable(
  'data_corrections',
  {
    ...baseColumns(),
    personId: uuid('person_id')
      .notNull()
      .references(() => persons.id),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    requestedVia: text('requested_via').notNull(),
    message: text('message').notNull(),
    status: correctionStatusEnum('status').notNull().default('diajukan'),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolutionNote: text('resolution_note'),
  },
  (t) => [index('data_corrections_fy_idx').on(t.fiscalYearId, t.status)],
);
