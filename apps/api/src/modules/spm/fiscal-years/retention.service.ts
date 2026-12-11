import {
  type AnonymizeResultDto,
  DEFAULT_RETENTION_YEARS,
  type RetentionStatusDto,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { Errors } from '../../../common/errors/api-exception';
import { FieldCipher } from '../../../crypto/field-cipher';
import { DbService } from '../../../db/db.module';
import type { FiscalYearRow } from '../../../db/schema';
import { AuditService } from '../../audit/audit.service';
import { FilesService } from '../../files/files.service';
import { FiscalYearsService } from './fiscal-years.service';
import { RetentionRepository } from './retention.repository';

const DAY_MS = 86400_000;

export function retentionDueAt(finalizedAt: Date | null, years: number): Date | null {
  if (!finalizedAt) return null;
  const d = new Date(finalizedAt);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}

/**
 * Masa simpan dan anonimisasi (Prinsip I, T135). Setelah `finalized_at` + masa simpan
 * (`app_settings.spm_retention_years`, bawaan 5 tahun) data perorangan tahun itu dilepas dari
 * `persons`, kolom 🔒 dan titik rumah dikosongkan, orang/KK yang tidak lagi dirujuk dihapus, dan
 * arsip finalisasi diganti arsip rekapitulasi (recap_json tetap). Dijalankan manual oleh super
 * admin atau oleh tugas harian.
 */
@Injectable()
export class RetentionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Retention');
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly dbs: DbService,
    private readonly repo: RetentionRepository,
    private readonly years: FiscalYearsService,
    private readonly filesSvc: FilesService,
    private readonly cipher: FieldCipher,
    private readonly audit: AuditService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.runDue();
    this.timer = setInterval(() => void this.runDue(), DAY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async status(year: number): Promise<RetentionStatusDto> {
    const fy = await this.years.get(year);
    const retentionYears = await this.repo.retentionYears(DEFAULT_RETENTION_YEARS);
    return this.toStatus(fy, retentionYears);
  }

  async anonymize(actor: SessionUser | null, year: number): Promise<AnonymizeResultDto> {
    const retentionYears = await this.repo.retentionYears(DEFAULT_RETENTION_YEARS);
    const oldFiles: string[] = [];
    const result = await this.dbs.transaction(async () => {
      const fy = await this.years.lockForCycle(year);
      const st = this.toStatus(fy, retentionYears);
      if (fy.anonymizedAt) throw Errors.conflict(`Tahun anggaran ${year} sudah dianonimkan`);
      if (fy.status !== 'final') throw Errors.conflict('Anonimisasi hanya untuk tahun anggaran berstatus final');
      if (!st.eligible) {
        throw Errors.conflict(`Masa simpan belum terlewati; anonimisasi paling cepat ${st.dueAt!.slice(0, 10)}`);
      }
      await this.repo.enableBypass();
      const counts = await this.repo.detachPersons(fy.id, this.cipher.encrypt(''));
      let archivesReplaced = 0;
      for (const snap of await this.repo.snapshotsOf(fy.id)) {
        const zip = await this.recapArchive(year, snap.revisionNo, snap.recapJson);
        const owner = actor ?? { id: snap.createdBy ?? fy.finalizedBy } as SessionUser;
        const file = await this.filesSvc.store(owner, 'arsip', zip, { encrypt: true });
        await this.repo.replaceArchive(snap.id, fy.id, file.id, createHash('sha256').update(zip).digest());
        oldFiles.push(snap.archiveFileId);
        archivesReplaced++;
      }
      const dto = await this.years.setCycleState(fy.id, { anonymizedAt: new Date() });
      const out: AnonymizeResultDto = { year, anonymizedAt: dto.anonymizedAt!, ...counts, archivesReplaced };
      if (!actor) {
        await this.audit.record({
          action: 'fiscal_year.anonymize',
          entity: 'fiscal_year',
          entityId: fy.id,
          actor: null,
          meta: { ip: null, userAgent: 'tugas-terjadwal' },
          detail: { ...out },
        });
      }
      return out;
    });
    // Berkas arsip lama (berisi data perorangan) dihapus setelah transaksi berhasil.
    for (const id of oldFiles) await this.filesSvc.delete(id);
    return result;
  }

  /** Tugas harian: menganonimkan semua tahun yang sudah jatuh tempo. */
  async runDue(): Promise<number> {
    try {
      const years = await this.repo.dueYears(await this.repo.retentionYears(DEFAULT_RETENTION_YEARS));
      for (const y of years) await this.anonymize(null, y);
      if (years.length) this.logger.log(`${years.length} tahun anggaran dianonimkan otomatis`);
      return years.length;
    } catch (err) {
      this.logger.error(`Anonimisasi terjadwal gagal: ${err instanceof Error ? err.name : 'galat'}`);
      return 0;
    }
  }

  private toStatus(fy: FiscalYearRow, retentionYears: number): RetentionStatusDto {
    const due = fy.status === 'final' ? retentionDueAt(fy.finalizedAt, retentionYears) : null;
    return {
      year: fy.year,
      status: fy.status,
      retentionYears,
      finalizedAt: fy.finalizedAt ? fy.finalizedAt.toISOString() : null,
      dueAt: due ? due.toISOString() : null,
      anonymizedAt: fy.anonymizedAt ? fy.anonymizedAt.toISOString() : null,
      eligible: !fy.anonymizedAt && !!due && due.getTime() <= Date.now(),
    };
  }

  private async recapArchive(year: number, rev: number, recap: unknown): Promise<Buffer> {
    const zip = new JSZip();
    zip.file(`REKAP-SPM-5A-TA${year}-rev${rev}.json`, JSON.stringify(recap, null, 2));
    zip.file(
      'BACA-SAYA.txt',
      `Arsip rekapitulasi SPM Sub-urusan Bencana TA ${year} revisi ${rev}.\n` +
        'Data perorangan telah dianonimkan setelah masa simpan berakhir; arsip ini hanya memuat rekapitulasi.\n',
    );
    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }
}
