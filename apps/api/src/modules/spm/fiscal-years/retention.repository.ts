import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { appSettings, fiscalYearSnapshots, type FiscalYearSnapshotRow } from '../../../db/schema';

export const RETENTION_SETTING_KEY = 'spm_retention_years';

export interface AnonymizeCounts {
  residents: number;
  officers: number;
  personsDeleted: number;
  familiesDeleted: number;
}

const ANON_NAME = 'Anonim';
const ANON_REASON = 'Dianonimkan setelah masa simpan';

/**
 * Kueri anonimisasi tahun anggaran (T135). Semua metode dipanggil di dalam satu transaksi
 * yang sudah memasang `spm.anonymizing` (lihat `enableBypass`).
 */
@Injectable()
export class RetentionRepository {
  constructor(private readonly dbs: DbService) {}

  async retentionYears(fallback: number): Promise<number> {
    const [row] = await this.dbs.db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, RETENTION_SETTING_KEY))
      .limit(1);
    const v = row?.value;
    return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 50 ? v : fallback;
  }

  /** Pengecualian kunci tahun & arsip hanya untuk transaksi ini (SET LOCAL). */
  async enableBypass(): Promise<void> {
    await this.dbs.db.execute(sql`SELECT set_config('spm.anonymizing', 'on', true)`);
  }

  /**
   * Melepas baris perorangan tahun itu dari `persons`: setiap orang diganti satu catatan
   * anonim (hanya jenis kelamin), kolom terenkripsi dikosongkan, titik rumah dihapus.
   * `emptyEnc` = sandi teks kosong untuk kolom 🔒 yang NOT NULL.
   */
  async detachPersons(fiscalYearId: string, emptyEnc: Buffer): Promise<AnonymizeCounts> {
    const db = this.dbs.db;
    await db.execute(sql`
      CREATE TEMP TABLE spm_anon_map ON COMMIT DROP AS
      SELECT s.old_id, gen_random_uuid() AS new_id, p.gender
      FROM (
        SELECT person_id AS old_id FROM resident_records WHERE fiscal_year_id = ${fiscalYearId}
        UNION SELECT person_id FROM officer_records WHERE fiscal_year_id = ${fiscalYearId}
        UNION SELECT person_id FROM affected_persons WHERE fiscal_year_id = ${fiscalYearId}
        UNION SELECT person_id FROM data_corrections WHERE fiscal_year_id = ${fiscalYearId}
      ) s JOIN persons p ON p.id = s.old_id`);
    await db.execute(sql`
      CREATE TEMP TABLE spm_anon_families ON COMMIT DROP AS
      SELECT family_id AS id FROM resident_records WHERE fiscal_year_id = ${fiscalYearId} AND family_id IS NOT NULL
      UNION SELECT family_id FROM officer_records WHERE fiscal_year_id = ${fiscalYearId} AND family_id IS NOT NULL`);
    await db.execute(sql`
      INSERT INTO persons (id, full_name, gender, no_nik_reason)
      SELECT new_id, ${ANON_NAME}, gender, ${ANON_REASON} FROM spm_anon_map`);

    const residents = await db.execute(sql`
      UPDATE resident_records r SET
        person_id = m.new_id, family_id = NULL, address_enc = ${emptyEnc},
        special_needs_enc = CASE WHEN r.has_special_needs THEN ${emptyEnc}::bytea ELSE NULL END,
        home_location = NULL, approval_note = NULL, age_group_override_reason = NULL,
        row_version = r.row_version + 1, updated_at = now()
      FROM spm_anon_map m WHERE r.person_id = m.old_id AND r.fiscal_year_id = ${fiscalYearId}`);
    const officers = await db.execute(sql`
      UPDATE officer_records o SET
        person_id = m.new_id, family_id = NULL, address_enc = NULL,
        special_needs_enc = CASE WHEN o.has_special_needs THEN ${emptyEnc}::bytea ELSE NULL END,
        note = NULL, row_version = o.row_version + 1, updated_at = now()
      FROM spm_anon_map m WHERE o.person_id = m.old_id AND o.fiscal_year_id = ${fiscalYearId}`);
    await db.execute(sql`
      UPDATE affected_persons a SET person_id = m.new_id, updated_at = now()
      FROM spm_anon_map m WHERE a.person_id = m.old_id AND a.fiscal_year_id = ${fiscalYearId}`);
    await db.execute(sql`
      UPDATE data_corrections c SET person_id = m.new_id, message = '[dianonimkan]',
        resolution_note = NULL, updated_at = now()
      FROM spm_anon_map m WHERE c.person_id = m.old_id AND c.fiscal_year_id = ${fiscalYearId}`);
    await db.execute(sql`
      UPDATE import_rows SET payload_enc = NULL
      WHERE payload_enc IS NOT NULL
        AND batch_id IN (SELECT id FROM import_batches WHERE fiscal_year_id = ${fiscalYearId})`);

    const familiesDeleted = await db.execute(sql`
      DELETE FROM families f USING spm_anon_families t
      WHERE f.id = t.id
        AND NOT EXISTS (SELECT 1 FROM resident_records r WHERE r.family_id = f.id)
        AND NOT EXISTS (SELECT 1 FROM officer_records o WHERE o.family_id = f.id)`);
    // Orang yang masih tercatat pada tahun lain (atau menjadi kepala KK yang masih dipakai) dipertahankan.
    const personsDeleted = await db.execute(sql`
      DELETE FROM persons p USING spm_anon_map m
      WHERE p.id = m.old_id
        AND NOT EXISTS (SELECT 1 FROM resident_records r WHERE r.person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM officer_records o WHERE o.person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM affected_persons a WHERE a.person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM data_corrections c WHERE c.person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM families f WHERE f.head_person_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM persons q WHERE q.merged_into_id = p.id)`);
    return {
      residents: residents.rowCount ?? 0,
      officers: officers.rowCount ?? 0,
      personsDeleted: personsDeleted.rowCount ?? 0,
      familiesDeleted: familiesDeleted.rowCount ?? 0,
    };
  }

  snapshotsOf(fiscalYearId: string): Promise<FiscalYearSnapshotRow[]> {
    return this.dbs.db.select().from(fiscalYearSnapshots).where(eq(fiscalYearSnapshots.fiscalYearId, fiscalYearId));
  }

  async replaceArchive(snapshotId: string, fiscalYearId: string, fileId: string, sha256: Buffer): Promise<void> {
    await this.dbs.db
      .update(fiscalYearSnapshots)
      .set({ archiveFileId: fileId, sha256 })
      .where(and(eq(fiscalYearSnapshots.id, snapshotId), eq(fiscalYearSnapshots.fiscalYearId, fiscalYearId)));
  }

  /** Tahun final yang sudah melewati masa simpan dan belum dianonimkan. */
  async dueYears(retentionYears: number): Promise<number[]> {
    const res = await this.dbs.db.execute<{ year: number }>(sql`
      SELECT year FROM fiscal_years
      WHERE status = 'final' AND anonymized_at IS NULL AND finalized_at IS NOT NULL
        AND finalized_at + make_interval(years => ${retentionYears}) <= now()
      ORDER BY year`);
    return res.rows.map((r) => Number(r.year));
  }
}
