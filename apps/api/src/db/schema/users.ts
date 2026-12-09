import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, citext } from './_types';
import { roleEnum } from './enums';
import { regions } from './regions';

export const users = pgTable(
  'users',
  {
    ...baseColumns(),
    email: citext('email').unique(),
    phone: text('phone').unique(),
    passwordHash: text('password_hash').notNull(),
    role: roleEnum('role').notNull().default('relawan'),
    kelurahanId: uuid('kelurahan_id').references(() => regions.id),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  },
  (t) => [
    check('users_contact_required', sql`${t.email} IS NOT NULL OR ${t.phone} IS NOT NULL`),
    check(
      'users_pendata_kelurahan',
      sql`(${t.role} = 'pendata_kelurahan') = (${t.kelurahanId} IS NOT NULL)`,
    ),
    index('users_role_idx').on(t.role),
  ],
);

export type UserRow = typeof users.$inferSelect;
