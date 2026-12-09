import {
  type EmploymentStatus,
  type OfficerPosition,
  type OfficerRowNormalized,
  type RegionChoice,
  type RowError,
  type SessionUser,
  cellText,
  employmentFor,
  rowError,
  validateOfficerRow,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { BlindIndex } from '../../../crypto/blind-index';
import { FieldCipher } from '../../../crypto/field-cipher';
import { DbService } from '../../../db/db.module';
import { type FiscalYearRow, type ImportBatchRow, type OfficerRecordRow, officerRecords, persons } from '../../../db/schema';
import { PersonsService } from '../../persons/persons.service';
import type { ValidatedRow } from '../imports/import-validator';
import { RegionMatcher, spellingKey } from '../imports/region-matcher';
import type { SheetRow } from '../imports/xlsx-reader';
import { OfficersRepository } from './officers.repository';

export type OfficerImportRow = OfficerRowNormalized & { kelurahanId: string };

const KEL_COL = 9;

/** Jabatan dari status kepegawaian berkas; jabatan lama dipertahankan bila masih sesuai. */
export function positionFor(status: EmploymentStatus, current?: OfficerPosition): OfficerPosition {
  if (current && employmentFor(current, status) === status) return current;
  return status === 'non_aparatur' ? 'relawan' : 'lainnya';
}

/**
 * Impor Form 5.A.5 (khusus peran BPBD). Kelurahan kolom 9 dipakai sebagai kelurahan tugas dan,
 * bila posko/pos lapangan dicentang, kelurahan pos. Jenis bencana tidak ada di formulir
 * sehingga petugas baru bermasker 0 sampai dilengkapi di layar.
 */
@Injectable()
export class OfficerImport {
  constructor(
    private readonly dbs: DbService,
    private readonly matcher: RegionMatcher,
    private readonly blind: BlindIndex,
    private readonly cipher: FieldCipher,
    private readonly persons: PersonsService,
    private readonly repo: OfficersRepository,
  ) {}

  async validate(fy: FiscalYearRow, today: string, rows: SheetRow[], previous: RegionChoice[]) {
    const base = rows.map((r) => validateOfficerRow(r.raw, today));
    const spellings = new Map<string, number>();
    for (const r of rows) {
      const key = spellingKey(cellText(r.raw[KEL_COL]));
      if (key) spellings.set(key, (spellings.get(key) ?? 0) + 1);
    }
    const { map, choices } = await this.matcher.resolve(spellings, previous);

    const nikCount = new Map<string, number>();
    for (const b of base) if (b.normalized?.nik) nikCount.set(b.normalized.nik, (nikCount.get(b.normalized.nik) ?? 0) + 1);
    const byNik = new Map<string, OfficerRecordRow>();
    const hashes = [...nikCount.keys()].map((n) => this.blind.hash('nik', n));
    if (hashes.length) {
      const found = await this.dbs.db
        .select({ h: persons.nikHash, o: officerRecords })
        .from(officerRecords)
        .innerJoin(persons, eq(persons.id, officerRecords.personId))
        .where(and(eq(officerRecords.fiscalYearId, fy.id), inArray(persons.nikHash, hashes)));
      for (const f of found) byNik.set(f.h!.toString('hex'), f.o);
    }
    const names = [...new Set(base.filter((b) => b.normalized && !b.normalized.nik).map((b) => b.normalized!.fullName.toLowerCase()))];
    const noNik = names.length
      ? await this.dbs.db
          .select({ lowerName: sql<string>`lower(${persons.fullName})`, birthDate: persons.birthDate, o: officerRecords })
          .from(officerRecords)
          .innerJoin(persons, eq(persons.id, officerRecords.personId))
          .where(and(eq(officerRecords.fiscalYearId, fy.id), isNull(persons.nikHash), inArray(sql`lower(${persons.fullName})`, names)))
      : [];

    const results: ValidatedRow[] = rows.map((r, i) => {
      const b = base[i]!;
      const errors: RowError[] = [...b.errors];
      const warnings = [...b.warnings];
      const key = spellingKey(cellText(r.raw[KEL_COL]));
      const res = key ? map.get(key) : undefined;
      let kelurahanId: string | null = null;
      if (key && (!res || res.status === 'unknown')) {
        if (!errors.some((e) => e.column === KEL_COL)) errors.push(rowError(KEL_COL, 'WILAYAH_TIDAK_DIKENAL'));
      } else if (res?.status === 'choice') errors.push(rowError(KEL_COL, 'WILAYAH_PERLU_DIPILIH'));
      else if (res?.status === 'ok') kelurahanId = res.kelurahanId;
      const n = b.normalized;
      if (n?.nik && (nikCount.get(n.nik) ?? 0) > 1) errors.push(rowError(3, 'NIK_GANDA_BERKAS'));
      if (!n || !kelurahanId || errors.length) {
        return { rowNumber: r.rowNumber, normalized: null, errors, warnings, outcome: 'ditolak', targetId: null };
      }
      const existing = n.nik
        ? byNik.get(this.blind.hash('nik', n.nik).toString('hex'))
        : noNik.find((e) => e.lowerName === n.fullName.toLowerCase() && (n.birthDate === null || e.birthDate === n.birthDate))?.o;
      const normalized: OfficerImportRow = { ...n, kelurahanId };
      if (!existing) {
        warnings.push('Jenis bencana petugas tidak ada di Form 5.A.5; lengkapi di layar agar terhitung pada Form 5.A.6');
        return { rowNumber: r.rowNumber, normalized, errors, warnings, outcome: 'baru', targetId: null };
      }
      return { rowNumber: r.rowNumber, normalized, errors, warnings, outcome: this.same(existing, normalized) ? 'sama' : 'berubah', targetId: existing.id };
    });
    return { results, choices };
  }

  private same(o: OfficerRecordRow, n: OfficerImportRow): boolean {
    return (
      o.employmentStatus === n.employmentStatus &&
      o.dutyKelurahanId === n.kelurahanId &&
      (o.certifications ?? null) === n.certifications &&
      o.isTrcKlb === n.isTrcKlb &&
      o.isTrcPdb === n.isTrcPdb &&
      o.isPpe === n.isPpe &&
      (o.postType ?? null) === n.postType &&
      (o.note ?? null) === n.note &&
      o.isPoor === n.isPoor &&
      o.hasSpecialNeeds === n.hasSpecialNeeds &&
      (this.cipher.decryptNullable(o.addressEnc) ?? null) === n.address &&
      (this.cipher.decryptNullable(o.specialNeedsEnc) ?? null) === n.specialNeeds
    );
  }

  async write(user: SessionUser, fy: FiscalYearRow, batch: ImportBatchRow, rows: ValidatedRow[]): Promise<void> {
    for (const r of rows) {
      if (r.outcome !== 'baru' && r.outcome !== 'berubah') continue;
      const n = r.normalized as OfficerImportRow;
      const family = n.kk ? (await this.persons.findOrCreateFamily(n.kk, user.id)).family : null;
      const current = r.targetId ? await this.repo.findById(fy.id, r.targetId) : null;
      const values = {
        position: positionFor(n.employmentStatus, current?.position),
        employmentStatus: n.employmentStatus,
        dutyKelurahanId: n.kelurahanId,
        certifications: n.certifications,
        isTrcKlb: n.isTrcKlb,
        isTrcPdb: n.isTrcPdb,
        isPpe: n.isPpe,
        postType: n.postType,
        postKelurahanId: n.postType ? n.kelurahanId : null,
        note: n.note,
        familyId: family?.id ?? current?.familyId ?? null,
        addressEnc: this.cipher.encryptNullable(n.address),
        isPoor: n.isPoor,
        hasSpecialNeeds: n.hasSpecialNeeds,
        specialNeedsEnc: n.hasSpecialNeeds ? this.cipher.encryptNullable(n.specialNeeds) : null,
        importBatchId: batch.id,
      };
      if (current) {
        await this.repo.updateVersionless(current.id, values);
        continue;
      }
      const identity = { fullName: n.fullName, gender: n.gender, birthPlace: n.birthPlace, birthDate: n.birthDate ?? undefined };
      const person = n.nik
        ? (await this.persons.findOrCreateByNik(n.nik, identity, user.id)).person
        : (await this.persons.createWithoutNik(identity, n.noNikReason!, user.id, family?.id)).person;
      await this.repo.insert({ ...values, fiscalYearId: fy.id, personId: person.id, isOps: true, hazardMask: 0, createdBy: user.id });
    }
  }
}
