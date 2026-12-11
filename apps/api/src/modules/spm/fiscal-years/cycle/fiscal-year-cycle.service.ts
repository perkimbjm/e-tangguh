import {
  type FiscalYearDto,
  FORM_SET_VERSION,
  type FiscalYearSnapshotDto,
  RECAP_FORMS,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';
import { Errors } from '../../../../common/errors/api-exception';
import { DbService } from '../../../../db/db.module';
import { fiscalYearSnapshots, files, residentRecords, users } from '../../../../db/schema';
import { FilesService } from '../../../files/files.service';
import { ImportCleanup } from '../../imports/import-cleanup';
import { ImportsRepository } from '../../imports/imports.repository';
import { ExportsService } from '../../exports/exports.service';
import { RecapService } from '../../recap/recap.service';
import { FiscalYearsService } from '../fiscal-years.service';

/** Batas ukuran arsip finalisasi (ZIP seluruh formulir XLSX + PDF). */
const ARCHIVE_MAX_BYTES = 200 * 1024 * 1024;

/**
 * Siklus tahun anggaran (US6): finalisasi → arsip hanya-tambah; revisi membuka kembali tahun final
 * dengan nomor revisi baru; arsip setiap revisi tetap dapat diunduh.
 */
@Injectable()
export class FiscalYearCycleService {
  constructor(
    private readonly dbs: DbService,
    private readonly years: FiscalYearsService,
    private readonly exportsSvc: ExportsService,
    private readonly recap: RecapService,
    private readonly filesSvc: FilesService,
    private readonly importsRepo: ImportsRepository,
    private readonly importCleanup: ImportCleanup,
  ) {}

  async finalize(actor: SessionUser, year: number): Promise<FiscalYearDto & { sha256: string }> {
    return this.dbs.transaction(async () => {
      const fy = await this.years.assertWritable(year); // mengunci baris; tolak bila sudah final
      const [pending] = await this.dbs.db
        .select({ n: count() })
        .from(residentRecords)
        .where(
          and(
            eq(residentRecords.fiscalYearId, fy.id),
            eq(residentRecords.approvalStatus, 'menunggu'),
          ),
        );
      if ((pending?.n ?? 0) > 0) {
        throw Errors.conflict(
          `Tidak dapat difinalkan: ${pending!.n} baris warga masih menunggu persetujuan`,
        );
      }
      // Impor yang belum dikonfirmasi dibatalkan: berkas dan nilai barisnya dihapus sebelum dikunci.
      await this.importCleanup.cancelAll(await this.importsRepo.openBatchesOfYear(fy.id));
      const zip = await this.exportsSvc.exportAll(actor, year);
      const recapJson: Record<string, unknown> = {};
      for (const code of RECAP_FORMS) recapJson[code] = await this.recap.table(actor, year, code);
      const sha256 = createHash('sha256').update(zip.body).digest();
      // Arsip disimpan terenkripsi (files.is_encrypted); sidik SHA-256 dihitung dari isi asli.
      const file = await this.filesSvc.store(actor, 'arsip', zip.body, {
        maxBytes: ARCHIVE_MAX_BYTES,
        encrypt: true,
      });
      await this.dbs.db.insert(fiscalYearSnapshots).values({
        fiscalYearId: fy.id,
        revisionNo: fy.revisionNo,
        reason: fy.revisionReason,
        recapJson,
        archiveFileId: file.id,
        sha256,
        createdBy: actor.id,
      });
      const dto = await this.years.setCycleState(fy.id, {
        status: 'final',
        formSetVersion: FORM_SET_VERSION,
        finalizedAt: new Date(),
        finalizedBy: actor.id,
      });
      return { ...dto, sha256: sha256.toString('hex') };
    });
  }

  async openRevision(year: number, reason: string): Promise<FiscalYearDto> {
    return this.dbs.transaction(async () => {
      const fy = await this.years.lockForCycle(year);
      if (fy.status !== 'final') {
        throw Errors.conflict('Revisi hanya dapat dibuka untuk tahun anggaran berstatus final');
      }
      if (fy.anonymizedAt) {
        throw Errors.conflict('Tahun anggaran yang sudah dianonimkan tidak dapat direvisi');
      }
      return this.years.setCycleState(fy.id, {
        status: 'revisi',
        revisionNo: fy.revisionNo + 1,
        revisionReason: reason,
      });
    });
  }

  async snapshots(year: number): Promise<FiscalYearSnapshotDto[]> {
    const fy = await this.years.get(year);
    const rows = await this.dbs.db
      .select({
        revisionNo: fiscalYearSnapshots.revisionNo,
        reason: fiscalYearSnapshots.reason,
        sha256: fiscalYearSnapshots.sha256,
        size: files.size,
        createdAt: fiscalYearSnapshots.createdAt,
        role: users.role,
      })
      .from(fiscalYearSnapshots)
      .innerJoin(files, eq(files.id, fiscalYearSnapshots.archiveFileId))
      .leftJoin(users, eq(users.id, fiscalYearSnapshots.createdBy))
      .where(eq(fiscalYearSnapshots.fiscalYearId, fy.id))
      .orderBy(asc(fiscalYearSnapshots.revisionNo));
    return rows.map((r) => ({
      revisionNo: r.revisionNo,
      reason: r.reason,
      sha256: r.sha256.toString('hex'),
      archiveSize: Number(r.size),
      createdAt: r.createdAt.toISOString(),
      createdByRole: r.role ?? null,
    }));
  }

  async archive(
    year: number,
    rev: number,
  ): Promise<{ filename: string; stream: Readable; id: string }> {
    const fy = await this.years.get(year);
    const [snap] = await this.dbs.db
      .select()
      .from(fiscalYearSnapshots)
      .where(
        and(eq(fiscalYearSnapshots.fiscalYearId, fy.id), eq(fiscalYearSnapshots.revisionNo, rev)),
      )
      .limit(1);
    if (!snap) throw Errors.notFound(`Arsip revisi ${rev} tahun ${year} tidak ditemukan`);
    const { stream } = await this.filesSvc.openSystem(snap.archiveFileId);
    return { filename: `SPM-5A-TA${year}-rev${rev}.zip`, stream, id: snap.id };
  }
}
