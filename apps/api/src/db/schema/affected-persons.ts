import { boolean, index, integer, pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { disasterEvents } from './disaster-events';
import { affectedStatusEnum } from './enums';
import { fiscalYears } from './fiscal-years';
import { persons } from './persons';

/** Warga terdampak per kejadian (Form 5.A.9, 5.A.10). `fiscal_year_id` disalin dari kejadian untuk kunci tahun. */
export const affectedPersons = pgTable(
  'affected_persons',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    eventId: uuid('event_id')
      .notNull()
      .references(() => disasterEvents.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => persons.id),
    status: affectedStatusEnum('status').notNull(),
    isDisplaced: boolean('is_displaced').notNull().default(false),
    statusUpdatedAt: timestamp('status_updated_at', { withTimezone: true }).notNull().defaultNow(),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [unique('affected_persons_event_person_uq').on(t.eventId, t.personId), index('affected_persons_fy_idx').on(t.fiscalYearId)],
);

export type AffectedPersonRow = typeof affectedPersons.$inferSelect;
