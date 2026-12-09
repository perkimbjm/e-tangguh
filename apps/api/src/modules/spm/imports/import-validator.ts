import {
  type HazardRowNormalized,
  type ImportOutcome,
  type RegionChoice,
  type ResidentRowNormalized,
  type RowError,
  type SessionUser,
  cellText,
  rowError,
  validateHazardRow,
  validateResidentRow,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { BlindIndex } from '../../../crypto/blind-index';
import { FieldCipher } from '../../../crypto/field-cipher';
import type { FiscalYearRow, ResidentRecordRow } from '../../../db/schema';
import { HazardZonesRepository, matchZone } from '../hazard-zones/hazard-zones.repository';
import { ResidentsRepository } from '../residents/residents.repository';
import { type RegionResolution, RegionMatcher, spellingKey } from './region-matcher';
import type { OfficerImportRow } from '../officers/officer-import';
import type { SheetRow } from './xlsx-reader';

export type ResidentImportRow = ResidentRowNormalized & { kelurahanId: string; hazardZoneId: string; zoneMask: number };
export type HazardImportRow = HazardRowNormalized & { kelurahanId: string };

export interface ValidatedRow {
  rowNumber: number;
  normalized: ResidentImportRow | HazardImportRow | OfficerImportRow | null;
  errors: RowError[];
  warnings: string[];
  outcome: ImportOutcome;
  targetId: string | null;
}

export interface ValidationContext {
  fy: FiscalYearRow;
  user: SessionUser;
  formCode: '5.A.1' | '5.A.2' | '5.A.5';
  today: string;
}

type Existing = { rr: ResidentRecordRow; kkHash: Buffer | null };

const hashEq = (a: Buffer | null, b: Buffer | null) => (a === null ? b === null : b !== null && a.equals(b));

@Injectable()
export class ImportValidator {
  constructor(
    private readonly matcher: RegionMatcher,
    private readonly zones: HazardZonesRepository,
    private readonly residents: ResidentsRepository,
    private readonly blind: BlindIndex,
    private readonly cipher: FieldCipher,
  ) {}

  async validate(ctx: ValidationContext, rows: SheetRow[], previousChoices: RegionChoice[]) {
    const is5A1 = ctx.formCode === '5.A.1';
    const kelCol = is5A1 ? 10 : 7;

    // 1. Validasi tanpa basis data.
    const base = rows.map((r) =>
      is5A1 ? validateResidentRow(r.raw, ctx.today) : validateHazardRow(r.raw),
    );

    // 2. Padanan wilayah per ejaan.
    const spellings = new Map<string, number>();
    for (const r of rows) {
      const key = spellingKey(cellText(r.raw[kelCol]));
      if (key) spellings.set(key, (spellings.get(key) ?? 0) + 1);
    }
    const { map: regionMap, choices } = await this.matcher.resolve(spellings, previousChoices);

    // 3. Data pembanding dari basis data, sekali jalan.
    const nikCount = new Map<string, number>();
    for (const b of base) if (b.normalized?.nik) nikCount.set(b.normalized.nik, (nikCount.get(b.normalized.nik) ?? 0) + 1);
    const hashes = [...nikCount.keys()].map((n) => this.blind.hash('nik', n));
    const byNik = new Map<string, Existing>();
    for (const e of await this.residents.findByNikHashes(ctx.fy.id, hashes)) {
      byNik.set(e.nikHash!.toString('hex'), { rr: e.rr, kkHash: e.kkHash });
    }
    const noNikNames = [...new Set(base.filter((b) => b.normalized && !b.normalized.nik).map((b) => b.normalized!.fullName.toLowerCase()))];
    const noNikExisting = await this.residents.findNoNikByNames(ctx.fy.id, noNikNames);
    const kelIds = [...new Set([...regionMap.values()].flatMap((v) => (v.status === 'ok' ? [v.kelurahanId] : [])))];
    const zones = is5A1 ? await this.zones.forKelurahans(ctx.fy.id, kelIds) : [];

    const results: ValidatedRow[] = rows.map((r, i) => {
      const b = base[i]!;
      const errors = [...b.errors];
      const warnings = [...b.warnings];
      const kelurahanId = this.checkRegion(ctx, regionMap, cellText(r.raw[kelCol]), kelCol, errors);
      const n = b.normalized;
      if (n?.nik && (nikCount.get(n.nik) ?? 0) > 1) errors.push(rowError(4, 'NIK_GANDA_BERKAS'));
      if (!n || !kelurahanId || errors.length) {
        return { rowNumber: r.rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
      }
      const kkHash = n.kk ? this.blind.hash('kk', n.kk) : null;
      let existing: Existing | undefined;
      if (n.nik) existing = byNik.get(this.blind.hash('nik', n.nik).toString('hex'));
      else {
        const lower = n.fullName.toLowerCase();
        const birth = is5A1 ? (n as ResidentRowNormalized).birthDate : undefined;
        existing = noNikExisting.find(
          (e) => e.lowerName === lower && (birth === undefined || e.birthDate === birth) && hashEq(e.kkHash, kkHash),
        );
        if (!existing && is5A1 && noNikExisting.some((e) => e.lowerName === lower)) {
          warnings.push('Kemungkinan orang ganda tanpa NIK (nama sama); periksa sebelum menyetujui');
        }
      }
      if (existing && existing.rr.kelurahanId !== kelurahanId) {
        errors.push(rowError(4, 'NIK_KELURAHAN_LAIN'));
        return { rowNumber: r.rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
      }
      return is5A1
        ? this.finish5A1(r.rowNumber, n as ResidentRowNormalized, kelurahanId, kkHash, existing, zones, errors, warnings)
        : this.finish5A2(r.rowNumber, n as HazardRowNormalized, kelurahanId, existing, errors, warnings);
    });
    return { results, choices };
  }

  private checkRegion(
    ctx: ValidationContext,
    map: Map<string, RegionResolution>,
    text: string,
    col: number,
    errors: RowError[],
  ): string | null {
    const key = spellingKey(text);
    if (!key) return null;
    const res = map.get(key);
    if (!res || res.status === 'unknown') {
      if (!errors.some((e) => e.column === col)) errors.push(rowError(col, 'WILAYAH_TIDAK_DIKENAL'));
      return null;
    }
    if (res.status === 'choice') {
      errors.push(rowError(col, 'WILAYAH_PERLU_DIPILIH'));
      return null;
    }
    if (ctx.user.role === 'pendata_kelurahan' && res.kelurahanId !== ctx.user.kelurahanId) {
      errors.push(rowError(col, 'WILAYAH_BUKAN_HAK'));
      return null;
    }
    return res.kelurahanId;
  }

  private finish5A1(
    rowNumber: number,
    n: ResidentRowNormalized,
    kelurahanId: string,
    kkHash: Buffer | null,
    existing: Existing | undefined,
    zones: Awaited<ReturnType<HazardZonesRepository['forKelurahans']>>,
    errors: RowError[],
    warnings: string[],
  ): ValidatedRow {
    const zone = matchZone(zones, kelurahanId, n.rw, n.rt);
    if (!zone) {
      errors.push(rowError(9, 'DI_LUAR_KAWASAN_RAWAN'));
      return { rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
    }
    const normalized: ResidentImportRow = { ...n, kelurahanId, hazardZoneId: zone.id, zoneMask: zone.hazardMask };
    if (!existing) return { rowNumber, normalized, errors, warnings, outcome: 'baru', targetId: null };
    const rr = existing.rr;
    const same =
      rr.rw === n.rw &&
      rr.rt === n.rt &&
      rr.isPoor === n.isPoor &&
      rr.hasSpecialNeeds === n.hasSpecialNeeds &&
      rr.isFamilyHead === n.isFamilyHead &&
      hashEq(existing.kkHash, kkHash) &&
      this.cipher.decrypt(rr.addressEnc) === n.address &&
      (this.cipher.decryptNullable(rr.specialNeedsEnc) ?? null) === n.specialNeeds;
    return { rowNumber, normalized, errors, warnings, outcome: same ? 'sama' : 'berubah', targetId: rr.id };
  }

  private finish5A2(
    rowNumber: number,
    n: HazardRowNormalized,
    kelurahanId: string,
    existing: Existing | undefined,
    errors: RowError[],
    warnings: string[],
  ): ValidatedRow {
    if (!existing) {
      errors.push(rowError(n.nik ? 4 : 2, 'WARGA_TIDAK_DITEMUKAN'));
      return { rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
    }
    const normalized: HazardImportRow = { ...n, kelurahanId };
    const outcome = existing.rr.hazardMask === n.hazardMask ? 'sama' : 'berubah';
    return { rowNumber, normalized, errors, warnings, outcome, targetId: existing.rr.id };
  }
}
