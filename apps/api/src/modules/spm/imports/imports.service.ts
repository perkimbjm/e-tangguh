import {
  FORM_DEFINITIONS,
  type ImportFormCode,
  type ImportPreview,
  type RawRow,
  type RegionMappingInput,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { ApiException, Errors } from '../../../common/errors/api-exception';
import { DbService } from '../../../db/db.module';
import { type FiscalYearRow, type ImportBatchRow, users } from '../../../db/schema';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { OfficerImport } from '../officers/officer-import';
import { ImportValidator, type ValidatedRow } from './import-validator';
import { ImportsRepository } from './imports.repository';
import { ResidentImportWriter } from './resident-import.writer';
import { type SheetRow, readSheet } from './xlsx-reader';

const BPBD = ['operator_bpbd', 'admin_bpbd', 'super_admin'];

/** Tanggal hari ini di zona waktu Banjarmasin (WITA). */
export function todayWita(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
}

function counts(results: ValidatedRow[]) {
  const c = { rowsTotal: results.length, rowsNew: 0, rowsChanged: 0, rowsUnchanged: 0, rowsRejected: 0 };
  for (const r of results) {
    if (r.outcome === 'baru') c.rowsNew++;
    else if (r.outcome === 'berubah') c.rowsChanged++;
    else if (r.outcome === 'sama') c.rowsUnchanged++;
    else c.rowsRejected++;
  }
  return c;
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly dbs: DbService,
    private readonly repo: ImportsRepository,
    private readonly years: FiscalYearsService,
    private readonly validator: ImportValidator,
    private readonly writer: ResidentImportWriter,
    private readonly regions: RegionsRepository,
    private readonly officers: OfficerImport,
  ) {}

  /** Validasi sesuai formulir: 5.A.5 → petugas, lainnya → warga. */
  private runValidation(fy: FiscalYearRow, user: SessionUser, formCode: ImportFormCode, rows: SheetRow[], choices: ImportBatchRow['regionChoices']) {
    if (formCode === '5.A.5') return this.officers.validate(fy, todayWita(), rows, choices);
    return this.validator.validate({ fy, user, formCode, today: todayWita() }, rows, choices);
  }

  async upload(user: SessionUser, year: number, formCode: ImportFormCode, buffer: Buffer, sheetName?: string): Promise<ImportPreview> {
    if (formCode === '5.A.5' && !BPBD.includes(user.role)) {
      throw Errors.forbidden('Form 5.A.5 (daftar petugas) hanya dapat diimpor oleh BPBD');
    }
    const fy = await this.years.assertWritable(year);
    const form = FORM_DEFINITIONS[formCode]!;
    const sha = createHash('sha256').update(buffer).digest();
    const warnings: string[] = [];
    if (await this.repo.wasConfirmedBefore(sha)) {
      warnings.push('Berkas yang sama persis pernah dikonfirmasi; baris yang tidak berubah akan dilewati');
    }
    const sheet = await readSheet(buffer, form, sheetName);
    if (sheet.writtenYear !== null && sheet.writtenYear !== year) {
      throw Errors.validation({ file: `Berkas untuk tahun anggaran ${sheet.writtenYear}, bukan ${year}` });
    }
    if (sheet.rows.length === 0) throw Errors.validation({ file: 'Tidak ada baris data di bawah kepala formulir' });

    const batch = await this.repo.createBatch({
      fiscalYearId: fy.id,
      formCode,
      kelurahanId: user.role === 'pendata_kelurahan' ? user.kelurahanId : null,
      fileSha256: sha,
      uploadedBy: user.id,
      createdBy: user.id,
      warnings,
    });
    await this.repo.insertRawRows(batch.id, sheet.rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw })));
    const updated = await this.revalidate(fy, batch, sheet.rows);
    return this.preview(updated);
  }

  async get(user: SessionUser, year: number, id: string): Promise<ImportPreview> {
    const fy = await this.years.get(year);
    return this.preview(await this.load(user, fy.id, id));
  }

  async load(user: SessionUser, fiscalYearId: string, id: string): Promise<ImportBatchRow> {
    const batch = await this.repo.findBatch(fiscalYearId, id);
    // Berkas milik orang lain dilaporkan tidak ditemukan bagi pendata.
    if (!batch || (batch.uploadedBy !== user.id && !BPBD.includes(user.role))) {
      throw Errors.notFound('Berkas impor tidak ditemukan');
    }
    return batch;
  }

  async mapRegions(user: SessionUser, year: number, id: string, input: RegionMappingInput): Promise<ImportPreview> {
    const fy = await this.years.assertWritable(year);
    const batch = this.assertOpen(await this.load(user, fy.id, id));
    const choices = batch.regionChoices.map((c) => ({ ...c }));
    for (const pick of input.choices) {
      const c = choices.find((x) => x.spelling === pick.spelling);
      if (!c) throw Errors.validation({ spelling: 'Ejaan wilayah tidak ada pada berkas ini' });
      const region = await this.regions.findById(pick.kelurahanId);
      if (!region || region.level !== 'kelurahan') throw Errors.validation({ kelurahanId: 'Kelurahan tidak ditemukan' });
      c.chosenId = region.id;
    }
    const saved = await this.repo.updateBatch(batch.id, { regionChoices: choices });
    return this.preview(await this.revalidate(fy, saved));
  }

  /** Konfirmasi dalam satu transaksi: validasi ulang, tulis baris sah, hapus data mentah. */
  async confirm(user: SessionUser, year: number, id: string): Promise<ImportPreview> {
    const fy = await this.years.assertWritable(year);
    await this.load(user, fy.id, id);
    return this.dbs.transaction(async () => {
      const batch = this.assertOpen((await this.repo.lockBatch(id))!);
      if (batch.regionChoices.some((c) => !c.chosenId)) {
        throw new ApiException(409, 'WILAYAH_PERLU_DIPILIH', 'Pilih padanan kelurahan terlebih dahulu');
      }
      const uploader = await this.uploader(batch.uploadedBy);
      const rows = await this.rawRows(batch.id);
      const formCode = batch.formCode as ImportFormCode;
      const { results } = await this.runValidation(fy, uploader, formCode, rows, batch.regionChoices);
      if (formCode === '5.A.5') await this.officers.write(uploader, fy, batch, results);
      else await this.writer.write(uploader, fy, batch, results);
      await this.repo.saveResults(batch.id, results);
      const done = await this.repo.updateBatch(batch.id, { ...counts(results), status: 'dikonfirmasi', confirmedAt: new Date() });
      await this.repo.scrubBatch(batch.id);
      return this.preview(done);
    });
  }

  async cancel(user: SessionUser, year: number, id: string): Promise<ImportPreview> {
    const fy = await this.years.assertWritable(year);
    const batch = this.assertOpen(await this.load(user, fy.id, id));
    const done = await this.repo.updateBatch(batch.id, { status: 'dibatalkan' });
    await this.repo.scrubBatch(batch.id);
    return this.preview(done);
  }

  async rejectedRows(user: SessionUser, year: number, id: string) {
    const fy = await this.years.get(year);
    const batch = await this.load(user, fy.id, id);
    const rows = await this.repo.listRows(batch.id);
    return rows.filter((r) => r.errors.length > 0).map((r) => ({ rowNumber: r.rowNumber, errors: r.errors }));
  }

  private assertOpen(batch: ImportBatchRow): ImportBatchRow {
    if (batch.status !== 'divalidasi') throw Errors.conflict(`Berkas sudah ${batch.status}`);
    return batch;
  }

  private async uploader(userId: string): Promise<SessionUser> {
    const [u] = await this.dbs.db.select().from(users).where(eq(users.id, userId)).limit(1);
    return { id: u!.id, email: u!.email, phone: u!.phone, role: u!.role, kelurahanId: u!.kelurahanId };
  }

  private async rawRows(batchId: string): Promise<SheetRow[]> {
    const rows = await this.repo.listRows(batchId);
    if (rows.some((r) => r.raw === null)) {
      throw Errors.conflict('Data mentah berkas sudah dihapus (lebih dari 7 hari); unggah ulang berkas');
    }
    return rows.map((r) => ({
      rowNumber: r.rowNumber,
      raw: Object.fromEntries(Object.entries(r.raw!).map(([k, v]) => [Number(k), v])) as RawRow,
    }));
  }

  private async revalidate(fy: FiscalYearRow, batch: ImportBatchRow, rows?: SheetRow[]): Promise<ImportBatchRow> {
    const uploader = await this.uploader(batch.uploadedBy);
    const { results, choices } = await this.runValidation(
      fy,
      uploader,
      batch.formCode as ImportFormCode,
      rows ?? (await this.rawRows(batch.id)),
      batch.regionChoices,
    );
    await this.repo.saveResults(batch.id, results);
    return this.repo.updateBatch(batch.id, { ...counts(results), regionChoices: choices });
  }

  private async preview(batch: ImportBatchRow): Promise<ImportPreview> {
    const rows = await this.repo.listRows(batch.id);
    return {
      id: batch.id,
      formCode: batch.formCode as ImportFormCode,
      status: batch.status,
      rowsTotal: batch.rowsTotal,
      rowsNew: batch.rowsNew,
      rowsChanged: batch.rowsChanged,
      rowsUnchanged: batch.rowsUnchanged,
      rowsRejected: batch.rowsRejected,
      regionChoices: batch.regionChoices,
      warnings: batch.warnings,
      errors: rows.filter((r) => r.errors.length).map((r) => ({ rowNumber: r.rowNumber, errors: r.errors })),
      rowWarnings: rows.filter((r) => r.warnings.length).map((r) => ({ rowNumber: r.rowNumber, warnings: r.warnings })),
      createdAt: batch.createdAt.toISOString(),
      confirmedAt: batch.confirmedAt?.toISOString() ?? null,
    };
  }
}
