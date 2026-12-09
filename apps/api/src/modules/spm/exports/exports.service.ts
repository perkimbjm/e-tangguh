import {
  EXPORT_FORMS,
  type ExportFormCode,
  RECAP_FORMS,
  type RecapFormCode,
  type SessionUser,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import JSZip from 'jszip';
import { Errors } from '../../../common/errors/api-exception';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { DbService } from '../../../db/db.module';
import { appSettings } from '../../../db/schema';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { RecapRepository } from '../recap/recap.repository';
import { RecapService } from '../recap/recap.service';
import type { ExportSheet, ReportMeta } from './export-types';
import { writePdf } from './pdf-writer';
import { form5A1Sheet } from './providers/form-5a1.provider';
import { form5A2Sheet } from './providers/form-5a2.provider';
import { OfficerSource } from './providers/form-5a5.provider';
import { recapSheet } from './providers/recap.provider';
import { ResidentSource } from './providers/resident-source';
import { writeXlsx } from './xlsx-writer';

export type ExportFormat = 'xlsx' | 'pdf';
const DEFAULT_REGION = { provinsi: 'KALIMANTAN SELATAN', kabupatenKota: 'KOTA BANJARMASIN' };
const DETAIL_FORMS: readonly string[] = ['5.A.1', '5.A.2'];

export interface ExportFile {
  filename: string;
  contentType: string;
  body: Buffer;
}

@Injectable()
export class ExportsService {
  constructor(
    private readonly years: FiscalYearsService,
    private readonly residents: ResidentSource,
    private readonly recap: RecapService,
    private readonly recapRepo: RecapRepository,
    private readonly dbs: DbService,
    private readonly officers: OfficerSource,
  ) {}

  /** Wilayah kepala laporan dari `app_settings.report_region`, bawaan Kota Banjarmasin. */
  async meta(year: number): Promise<ReportMeta> {
    const [row] = await this.dbs.db.select().from(appSettings).where(eq(appSettings.key, 'report_region')).limit(1);
    const v = (row?.value ?? {}) as Partial<typeof DEFAULT_REGION>;
    return { provinsi: v.provinsi ?? DEFAULT_REGION.provinsi, kabupatenKota: v.kabupatenKota ?? DEFAULT_REGION.kabupatenKota, year };
  }

  async sheet(user: SessionUser, year: number, formCode: string, kelurahanId?: string): Promise<ExportSheet> {
    if (!(EXPORT_FORMS as readonly string[]).includes(formCode)) throw Errors.notFound(`Ekspor Form ${formCode} belum tersedia`);
    if (user.role === 'pendata_kelurahan' && !DETAIL_FORMS.includes(formCode)) {
      throw Errors.forbidden('Pendata kelurahan hanya dapat mengekspor Form 5.A.1 dan 5.A.2 kelurahannya');
    }
    const fy = await this.years.get(year);
    const scope = KelurahanScope.resolve(user, kelurahanId);
    if ((RECAP_FORMS as readonly string[]).includes(formCode)) {
      return recapSheet(await this.recap.table(user, year, formCode as RecapFormCode, scope ?? undefined));
    }
    if (formCode === '5.A.5') return this.officers.sheet(fy);
    const rows = await this.residents.list(fy.id, scope);
    if (formCode === '5.A.1') return form5A1Sheet(rows);
    return form5A2Sheet(rows, await this.recapRepo.variations(fy.id, null));
  }

  async exportForm(user: SessionUser, year: number, formCode: string, format: ExportFormat, kelurahanId?: string): Promise<ExportFile> {
    const sheet = await this.sheet(user, year, formCode, kelurahanId);
    const meta = await this.meta(year);
    const base = `Form-${formCode}-TA${year}`;
    return format === 'pdf'
      ? { filename: `${base}.pdf`, contentType: 'application/pdf', body: await writePdf([sheet], meta) }
      : {
          filename: `${base}.xlsx`,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          body: await writeXlsx([sheet], meta),
        };
  }

  /** Paket ZIP: satu XLSX + satu PDF per formulir yang tersedia. */
  async exportAll(user: SessionUser, year: number): Promise<ExportFile> {
    const meta = await this.meta(year);
    const zip = new JSZip();
    for (const code of EXPORT_FORMS as readonly ExportFormCode[]) {
      const sheet = await this.sheet(user, year, code);
      zip.file(`Form-${code}-TA${year}.xlsx`, await writeXlsx([sheet], meta));
      zip.file(`Form-${code}-TA${year}.pdf`, await writePdf([sheet], meta));
    }
    const body = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    return { filename: `SPM-5A-TA${year}.zip`, contentType: 'application/zip', body };
  }
}
