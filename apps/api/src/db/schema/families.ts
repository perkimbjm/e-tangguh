import { char, pgTable, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, bytea } from './_types';
import { persons } from './persons';

export const families = pgTable('families', {
  ...baseColumns(),
  kkEnc: bytea('kk_enc').notNull(),
  kkHash: bytea('kk_hash').notNull().unique(),
  kkLast4: char('kk_last4', { length: 4 }).notNull(),
  headPersonId: uuid('head_person_id').references(() => persons.id),
});

export type FamilyRow = typeof families.$inferSelect;
