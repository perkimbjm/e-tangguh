import { sql } from 'drizzle-orm';
import { check, customType, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';
import { files } from './files';
import { fiscalYears } from './fiscal-years';
import { hazardTypes } from './hazard-types';
import { regions } from './regions';

/** Titik geografi EPSG:4326; ditulis/dibaca lewat SQL (ST_MakePoint / ST_X, ST_Y). */
const geographyPoint = customType<{ data: string }>({ dataType: () => 'geography(Point,4326)' });

/**
 * Kejadian bencana (Form 5.A.12). `emergency_declared_at` null = status darurat tidak dikeluarkan;
 * kategori < 24 jam / > 24 jam diturunkan dari selisihnya terhadap `reported_at`.
 */
export const disasterEvents = pgTable(
  'disaster_events',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    name: text('name').notNull(),
    hazardTypeId: uuid('hazard_type_id')
      .notNull()
      .references(() => hazardTypes.id),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    reportedAt: timestamp('reported_at', { withTimezone: true }).notNull(),
    locationText: text('location_text').notNull(),
    kelurahanId: uuid('kelurahan_id').references(() => regions.id),
    location: geographyPoint('location'),
    emergencyDeclaredAt: timestamp('emergency_declared_at', { withTimezone: true }),
    emergencyDocFileId: uuid('emergency_doc_file_id').references(() => files.id),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    index('disaster_events_fy_occurred_idx').on(t.fiscalYearId, t.occurredAt),
    check('disaster_events_reported_after', sql`${t.reportedAt} >= ${t.occurredAt}`),
    check('disaster_events_declared_after', sql`${t.emergencyDeclaredAt} IS NULL OR ${t.emergencyDeclaredAt} >= ${t.occurredAt}`),
    check('disaster_events_name_not_blank', sql`length(btrim(${t.name})) > 0`),
  ],
);

export type DisasterEventRow = typeof disasterEvents.$inferSelect;
