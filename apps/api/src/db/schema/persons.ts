import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  char,
  check,
  date,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { baseColumns, bytea } from './_types';
import { genderEnum } from './enums';

/**
 * Satu orang tercatat satu kali (Prinsip III). NIK hanya disimpan terenkripsi (`nik_enc`),
 * dicari lewat indeks buta (`nik_hash`), dan ditampilkan tersamar (`nik_last4`).
 * Tanggal lahir di masa depan ditolak pemicu `persons_birth_date_guard` (migrasi spm_year_lock).
 */
export const persons = pgTable(
  'persons',
  {
    ...baseColumns(),
    nikEnc: bytea('nik_enc'),
    nikHash: bytea('nik_hash'),
    nikLast4: char('nik_last4', { length: 4 }),
    noNikReason: text('no_nik_reason'),
    fullName: text('full_name').notNull(),
    gender: genderEnum('gender').notNull(),
    birthPlace: text('birth_place'),
    birthDate: date('birth_date'),
    mergedIntoId: uuid('merged_into_id').references((): AnyPgColumn => persons.id),
  },
  (t) => [
    uniqueIndex('persons_nik_hash_uq').on(t.nikHash).where(sql`${t.nikHash} IS NOT NULL`),
    index('persons_full_name_trgm').using('gin', t.fullName.op('gin_trgm_ops')),
    index('persons_birth_date_idx').on(t.birthDate),
    check(
      'persons_nik_xor_reason',
      sql`(${t.nikHash} IS NOT NULL) <> (${t.noNikReason} IS NOT NULL)`,
    ),
    check(
      'persons_nik_parts',
      sql`(${t.nikHash} IS NULL) = (${t.nikEnc} IS NULL) AND (${t.nikHash} IS NULL) = (${t.nikLast4} IS NULL)`,
    ),
    check('persons_full_name_not_blank', sql`length(btrim(${t.fullName})) > 0`),
  ],
);

export type PersonRow = typeof persons.$inferSelect;
