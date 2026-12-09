import { bigserial, boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { affectedPersons } from './affected-persons';
import { affectedStatusEnum } from './enums';
import { users } from './users';

/** Riwayat status korban, hanya-tambah (pemicu menolak UPDATE/DELETE). */
export const affectedStatusHistory = pgTable(
  'affected_status_history',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    affectedPersonId: uuid('affected_person_id')
      .notNull()
      .references(() => affectedPersons.id),
    status: affectedStatusEnum('status').notNull(),
    isDisplaced: boolean('is_displaced').notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
    changedBy: uuid('changed_by').references(() => users.id),
    note: text('note'),
  },
  (t) => [index('affected_status_history_person_idx').on(t.affectedPersonId, t.changedAt)],
);

export type AffectedStatusHistoryRow = typeof affectedStatusHistory.$inferSelect;
