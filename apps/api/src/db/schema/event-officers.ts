import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, unique, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { disasterEvents } from './disaster-events';
import { postTypeEnum } from './enums';
import { fiscalYears } from './fiscal-years';
import { officerRecords } from './officer-records';
import { regions } from './regions';

/** Petugas aktif per kejadian (Form 5.A.11). */
export const eventOfficers = pgTable(
  'event_officers',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    eventId: uuid('event_id')
      .notNull()
      .references(() => disasterEvents.id),
    officerRecordId: uuid('officer_record_id')
      .notNull()
      .references(() => officerRecords.id),
    isTrcKlb: boolean('is_trc_klb').notNull().default(false),
    isTrcPdb: boolean('is_trc_pdb').notNull().default(false),
    isPpe: boolean('is_ppe').notNull().default(false),
    isOps: boolean('is_ops').notNull().default(false),
    postType: postTypeEnum('post_type'),
    postKecamatanId: uuid('post_kecamatan_id').references(() => regions.id),
    postKelurahanId: uuid('post_kelurahan_id').references(() => regions.id),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    unique('event_officers_event_officer_uq').on(t.eventId, t.officerRecordId),
    check('event_officers_post', sql`${t.postType} IS NULL OR ${t.postKecamatanId} IS NOT NULL OR ${t.postKelurahanId} IS NOT NULL`),
  ],
);

export type EventOfficerRow = typeof eventOfficers.$inferSelect;
