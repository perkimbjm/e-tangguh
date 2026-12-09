import { bigint, boolean, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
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
    /** SHA-256 isi asli (sebelum enkripsi). */
    sha256: bytea('sha256').notNull(),
    /** Isi disimpan terenkripsi AES-256-GCM (wajib untuk impor, arsip, dokumen). */
    isEncrypted: boolean('is_encrypted').notNull().default(false),
  },
  (t) => [index('files_owner_idx').on(t.ownerUserId)],
);

export type FileRow = typeof files.$inferSelect;
