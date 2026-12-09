import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, unique, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, multiPolygon4326 } from './_types';
import { hazardZoneBasisEnum } from './enums';
import { fiscalYears } from './fiscal-years';
import { regions } from './regions';

/** Kawasan rawan bencana per tahun pada tingkat RT/RW (FR-026). `rt` null = seluruh RW. */
export const hazardZones = pgTable(
  'hazard_zones',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    kelurahanId: uuid('kelurahan_id')
      .notNull()
      .references(() => regions.id),
    rw: text('rw').notNull(),
    rt: text('rt'),
    hazardMask: smallint('hazard_mask').notNull(),
    basis: hazardZoneBasisEnum('basis').notNull(),
    basisRef: text('basis_ref').notNull(),
    geom: multiPolygon4326('geom'),
  },
  (t) => [
    // NULLS NOT DISTINCT: hanya satu kawasan "seluruh RW" per RW.
    unique('hazard_zones_unique').on(t.fiscalYearId, t.kelurahanId, t.rw, t.rt).nullsNotDistinct(),
    index('hazard_zones_geom_gist').using('gist', t.geom),
    check('hazard_zones_mask_range', sql`${t.hazardMask} BETWEEN 1 AND 1023`),
  ],
);

export type HazardZoneRow = typeof hazardZones.$inferSelect;
