import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, smallint, text, unique, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, bytea } from './_types';
import { employmentStatusEnum, officerPositionEnum, postTypeEnum } from './enums';
import { families } from './families';
import { fiscalYears } from './fiscal-years';
import { importBatches } from './import-batches';
import { persons } from './persons';
import { regions } from './regions';

/**
 * Petugas dan aparatur per tahun (Form 5.A.5; dasar hitungan 5.A.4 dan 5.A.6).
 * `volunteer_id` merujuk relawan fitur 001; belum ada FK karena tabel relawan belum tersedia.
 * Kolom data diri cadangan (`address_enc`, `is_poor`, `has_special_needs`, `special_needs_enc`,
 * `family_id`) dipakai bila orang itu tidak tercatat sebagai warga pada tahun yang sama.
 */
export const officerRecords = pgTable(
  'officer_records',
  {
    ...baseColumns(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => persons.id),
    volunteerId: uuid('volunteer_id'),
    position: officerPositionEnum('position').notNull(),
    employmentStatus: employmentStatusEnum('employment_status').notNull(),
    dutyKelurahanId: uuid('duty_kelurahan_id').references(() => regions.id),
    certifications: text('certifications'),
    isTrcKlb: boolean('is_trc_klb').notNull().default(false),
    isTrcPdb: boolean('is_trc_pdb').notNull().default(false),
    isPpe: boolean('is_ppe').notNull().default(false),
    isOps: boolean('is_ops').notNull().default(false),
    postType: postTypeEnum('post_type'),
    postKelurahanId: uuid('post_kelurahan_id').references(() => regions.id),
    hazardMask: smallint('hazard_mask').notNull().default(0),
    note: text('note'),
    familyId: uuid('family_id').references(() => families.id),
    addressEnc: bytea('address_enc'),
    isPoor: boolean('is_poor'),
    hasSpecialNeeds: boolean('has_special_needs'),
    specialNeedsEnc: bytea('special_needs_enc'),
    importBatchId: uuid('import_batch_id').references(() => importBatches.id),
    rowVersion: integer('row_version').notNull().default(1),
  },
  (t) => [
    unique('officer_records_fy_person_uq').on(t.fiscalYearId, t.personId),
    index('officer_records_duty_idx').on(t.fiscalYearId, t.dutyKelurahanId),
    check('officer_records_mask_range', sql`${t.hazardMask} BETWEEN 0 AND 1023`),
    check('officer_records_duty', sql`${t.position} = 'lainnya' OR ${t.dutyKelurahanId} IS NOT NULL`),
    check('officer_records_post', sql`${t.postType} IS NULL OR ${t.postKelurahanId} IS NOT NULL`),
    check(
      'officer_records_employment',
      sql`CASE ${t.position}
        WHEN 'kasi_trantibumlinmas' THEN ${t.employmentStatus} = 'pns'
        WHEN 'babinsa' THEN ${t.employmentStatus} = 'tni'
        WHEN 'bhabinkamtibmas' THEN ${t.employmentStatus} = 'polri'
        WHEN 'linmas' THEN ${t.employmentStatus} = 'satlinmas'
        WHEN 'relawan' THEN ${t.employmentStatus} = 'non_aparatur'
        ELSE TRUE END`,
    ),
    check('officer_records_special_needs', sql`${t.hasSpecialNeeds} IS NOT TRUE OR ${t.specialNeedsEnc} IS NOT NULL`),
  ],
);

export type OfficerRecordRow = typeof officerRecords.$inferSelect;
