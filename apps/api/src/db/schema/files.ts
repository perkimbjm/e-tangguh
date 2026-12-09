import { bigint, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, bytea } from './_types';
import { fileKindEnum } from './enums';
import { users } from './users';

export const files = pgTable(
  'files',
  {
    ...baseColumns(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id),
    kind: fileKindEnum('kind').notNull(),
    mime: text('mime').notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    storageKey: text('storage_key').notNull().unique(),
    sha256: bytea('sha256').notNull(),
  },
  (t) => [index('files_owner_idx').on(t.ownerUserId)],
);

export type FileRow = typeof files.$inferSelect;
