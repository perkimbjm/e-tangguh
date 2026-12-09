import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { baseColumns, bytea, geographyPoint4326 } from './_types';
import { ageGroupEnum, approvalStatusEnum, hazardSourceEnum, inactiveReasonEnum } from './enums';
import { families } from './families';
import { fiscalYears } from './fiscal-years';
import { hazardZones } from './hazard-zones';
import { importBatches } from './import-batches';
import { persons } from './persons';
import { regions } from './regions';
import { users } from './users';

/** Warga kawasan rawan bencana per tahun (Form 5.A.1, 5.A.2). Kolom *_enc terenkripsi. */
export const residentRecords = pgTable(
  'resident_records',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => persons.id),
    familyId: uuid('family_id').references(() => families.id),
    isFamilyHead: boolean('is_family_head').notNull().default(false),
    kelurahanId: uuid('kelurahan_id')
      .notNull()
      .references(() => regions.id),
    rw: text('rw').notNull(),
    rt: text('rt').notNull(),
    hazardZoneId: uuid('hazard_zone_id')
      .notNull()
      .references(() => hazardZones.id),
    addressEnc: bytea('address_enc').notNull(),
    /** Titik koordinat rumah opsional; hanya dibaca/diubah operator/admin BPBD. */
    homeLocation: geographyPoint4326('home_location'),
    isPoor: boolean('is_poor').notNull(),
    hasSpecialNeeds: boolean('has_special_needs').notNull(),
    specialNeedsEnc: bytea('special_needs_enc'),
    ageGroup: ageGroupEnum('age_group').notNull(),
    ageGroupOverrideReason: text('age_group_override_reason'),
    hazardMask: smallint('hazard_mask').notNull(),
    /** Asal nilai hazard_mask: kawasan rawan, koreksi petugas, atau impor Form 5.A.2. */
    hazardSource: hazardSourceEnum('hazard_source').notNull().default('kawasan'),
    isActive: boolean('is_active').notNull().default(true),
    inactiveReason: inactiveReasonEnum('inactive_reason'),
    inactiveDate: date('inactive_date'),
    approvalStatus: approvalStatusEnum('approval_status').notNull().default('menunggu'),
    approvalNote: text('approval_note'),
    approvedBy: uuid('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    source: text('source').notNull(),
    sourceDate: date('source_date').notNull(),
    importBatchId: uuid('import_batch_id').references(() => importBatches.id),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    unique('resident_records_fy_person_uq').on(t.fiscalYearId, t.personId),
    index('resident_records_scope_idx').on(t.fiscalYearId, t.kelurahanId, t.approvalStatus, t.isActive),
    index('resident_records_mask_idx').on(t.fiscalYearId, t.hazardMask),
    index('resident_records_family_idx').on(t.familyId),
    index('resident_records_batch_idx').on(t.importBatchId),
    index('resident_records_home_gist').using('gist', t.homeLocation),
    check('resident_records_special_needs', sql`NOT ${t.hasSpecialNeeds} OR ${t.specialNeedsEnc} IS NOT NULL`),
    check('resident_records_mask_range', sql`${t.hazardMask} BETWEEN 1 AND 1023`),
    check(
      'resident_records_inactive',
      sql`${t.isActive} = (${t.inactiveReason} IS NULL) AND (${t.inactiveReason} IS NULL) = (${t.inactiveDate} IS NULL)`,
    ),
  ],
);

export type ResidentRecordRow = typeof residentRecords.$inferSelect;
