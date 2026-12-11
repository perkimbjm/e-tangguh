import {
  type AgeGroup,
  type ResidentCreateInput,
  type ResidentDeactivateInput,
  type ResidentDetail,
  type ResidentListPage,
  type ResidentListQuery,
  type ResidentSaveResult,
  type ResidentUpdateInput,
  type SessionUser,
  ageGroup,
  toMask,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { ApiException, Errors } from '../../../common/errors/api-exception';
import { KelurahanScope } from '../../../common/guards/kelurahan-scope';
import { FieldCipher } from '../../../crypto/field-cipher';
import type { FiscalYearRow, ResidentRecordRow } from '../../../db/schema';
import { PersonsService } from '../../persons/persons.service';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { HazardZonesRepository } from '../hazard-zones/hazard-zones.repository';
import { parsePoint, toPointValue } from './home-location';
import { toDetail, toListItem } from './residents.mapper';
import { ResidentsRepository } from './residents.repository';

export function initialApproval(user: SessionUser) {
  return user.role === 'pendata_kelurahan'
    ? { approvalStatus: 'menunggu' as const, approvedBy: null, approvedAt: null }
    : { approvalStatus: 'disetujui' as const, approvedBy: user.id, approvedAt: new Date() };
}

export function computeAgeGroup(fy: FiscalYearRow, birthDate: string | null, override?: AgeGroup | null): AgeGroup {
  if (override) return override;
  if (!birthDate) throw Errors.validation({ birthDate: 'Tanggal lahir wajib untuk menghitung kelompok umur' });
  return ageGroup(birthDate, fy.ageReferenceDate, fy.ageBands);
}

/** Hanya peran BPBD yang boleh melihat/mengisi titik koordinat rumah. */
export function canSeeHomeLocation(user: SessionUser): boolean {
  return user.role !== 'pendata_kelurahan';
}

function homeLocationValue(user: SessionUser, input: { homeLocation?: { lat: number; lon: number } | null }) {
  if (input.homeLocation === undefined) return undefined;
  if (!canSeeHomeLocation(user)) throw Errors.forbidden('Titik koordinat rumah hanya dapat diisi operator/admin BPBD');
  return input.homeLocation ? toPointValue(input.homeLocation) : null;
}

const outsideZone = () =>
  new ApiException(400, 'DI_LUAR_KAWASAN_RAWAN', 'RT/RW belum ditetapkan sebagai kawasan rawan. Minta penetapan kawasan kepada admin BPBD bila memang rawan.', {
    rw: 'RT/RW di luar kawasan rawan',
  });

@Injectable()
export class ResidentsService {
  constructor(
    private readonly repo: ResidentsRepository,
    private readonly years: FiscalYearsService,
    private readonly zones: HazardZonesRepository,
    private readonly persons: PersonsService,
    private readonly cipher: FieldCipher,
  ) {}

  async list(user: SessionUser, year: number, q: ResidentListQuery): Promise<ResidentListPage> {
    const fy = await this.years.get(year);
    const kel = KelurahanScope.resolve(user, q.kelurahanId);
    const nikHash = q.nik ? this.persons.nikHash(q.nik) : null;
    const { rows, nextCursor } = await this.repo.list(fy.id, kel, q, nikHash);
    return { items: rows.map(toListItem), nextCursor };
  }

  async detail(user: SessionUser, year: number, id: string): Promise<ResidentDetail> {
    const fy = await this.years.get(year);
    const j = await this.repo.findJoined(fy.id, id);
    if (!j) throw Errors.notFound('Data warga tidak ditemukan');
    KelurahanScope.assertRowAccess(user, j.rr.kelurahanId);
    const detail = toDetail(j, this.cipher);
    if (canSeeHomeLocation(user)) detail.homeLocation = parsePoint(j.rr.homeLocation);
    return detail;
  }

  async create(user: SessionUser, year: number, input: ResidentCreateInput): Promise<ResidentSaveResult> {
    const fy = await this.years.assertWritable(year);
    KelurahanScope.resolve(user, input.kelurahanId);
    const homeLocation = homeLocationValue(user, input);
    const zone = await this.zones.resolve(fy.id, input.kelurahanId, input.rw, input.rt);
    if (!zone) throw outsideZone();

    const identity = { fullName: input.fullName, gender: input.gender, birthPlace: input.birthPlace, birthDate: input.birthDate };
    let duplicateCandidates: ResidentSaveResult['duplicateCandidates'] = [];
    let person;
    if (input.nik) {
      person = (await this.persons.findOrCreateByNik(input.nik, identity, user.id)).person;
      const existing = await this.repo.findByPerson(fy.id, person.id);
      if (existing) {
        throw Errors.conflict(
          existing.kelurahanId === input.kelurahanId
            ? 'NIK ini sudah tercatat pada tahun anggaran ini'
            : 'NIK ini sudah tercatat di kelurahan lain pada tahun anggaran ini',
        );
      }
    } else {
      const family = input.kk ? (await this.persons.findOrCreateFamily(input.kk, user.id)).family : null;
      const res = await this.persons.createWithoutNik(identity, input.noNikReason!, user.id, family?.id);
      person = res.person;
      duplicateCandidates = res.candidates.map((c) => ({ personId: c.id, fullName: c.fullName, birthDate: c.birthDate }));
    }
    const family = input.kk
      ? (await this.persons.findOrCreateFamily(input.kk, user.id, input.isFamilyHead ? person.id : null)).family
      : null;

    const row = await this.repo.insert({
      fiscalYearId: fy.id,
      personId: person.id,
      familyId: family?.id ?? null,
      isFamilyHead: input.isFamilyHead,
      kelurahanId: input.kelurahanId,
      rw: input.rw,
      rt: input.rt,
      hazardZoneId: zone.id,
      addressEnc: this.cipher.encrypt(input.address),
      isPoor: input.isPoor,
      hasSpecialNeeds: input.hasSpecialNeeds,
      specialNeedsEnc: input.hasSpecialNeeds ? this.cipher.encryptNullable(input.specialNeeds) : null,
      ageGroup: computeAgeGroup(fy, person.birthDate ?? input.birthDate, input.ageGroupOverride?.group),
      ageGroupOverrideReason: input.ageGroupOverride?.reason ?? null,
      hazardMask: input.hazards ? toMask(input.hazards) : zone.hazardMask,
      hazardSource: input.hazards ? 'koreksi' : 'kawasan',
      source: input.source,
      sourceDate: input.sourceDate,
      homeLocation: homeLocation ?? null,
      createdBy: user.id,
      ...initialApproval(user),
    });
    if (!row) throw Errors.conflict('Orang ini sudah tercatat pada tahun anggaran ini');
    return { resident: await this.detail(user, year, row.id), duplicateCandidates };
  }

  async update(user: SessionUser, year: number, id: string, input: ResidentUpdateInput): Promise<ResidentSaveResult> {
    const fy = await this.years.assertWritable(year);
    const homeLocation = homeLocationValue(user, input);
    const current = await this.loadOwned(user, fy.id, id);
    if (input.kelurahanId) KelurahanScope.resolve(user, input.kelurahanId);
    const kel = input.kelurahanId ?? current.rr.kelurahanId;
    const rw = input.rw ?? current.rr.rw;
    const rt = input.rt ?? current.rr.rt;
    const moved = kel !== current.rr.kelurahanId || rw !== current.rr.rw || rt !== current.rr.rt;
    const zone = moved ? await this.zones.resolve(fy.id, kel, rw, rt) : null;
    if (moved && !zone) throw outsideZone();

    const values: Partial<ResidentRecordRow> = { kelurahanId: kel, rw, rt };
    if (zone) values.hazardZoneId = zone.id;
    if (input.hazards) {
      values.hazardMask = toMask(input.hazards);
      values.hazardSource = 'koreksi';
    } else if (zone) {
      values.hazardMask = zone.hazardMask;
      values.hazardSource = 'kawasan';
    }
    if (input.address !== undefined) values.addressEnc = this.cipher.encrypt(input.address);
    if (input.isPoor !== undefined) values.isPoor = input.isPoor;
    if (input.hasSpecialNeeds !== undefined) {
      values.hasSpecialNeeds = input.hasSpecialNeeds;
      values.specialNeedsEnc = input.hasSpecialNeeds ? this.cipher.encryptNullable(input.specialNeeds) : null;
    }
    if (input.isFamilyHead !== undefined) values.isFamilyHead = input.isFamilyHead;
    if (input.kk !== undefined) {
      const head = input.isFamilyHead ?? current.rr.isFamilyHead;
      values.familyId = input.kk
        ? (await this.persons.findOrCreateFamily(input.kk, user.id, head ? current.rr.personId : null)).family.id
        : null;
    }
    if (input.ageGroupOverride !== undefined) {
      values.ageGroup = computeAgeGroup(fy, current.birthDate, input.ageGroupOverride?.group);
      values.ageGroupOverrideReason = input.ageGroupOverride?.reason ?? null;
    }
    if (input.source !== undefined) values.source = input.source;
    if (input.sourceDate !== undefined) values.sourceDate = input.sourceDate;
    if (homeLocation !== undefined) values.homeLocation = homeLocation;
    if (current.rr.hasSpecialNeeds && values.hasSpecialNeeds === undefined && input.specialNeeds !== undefined) {
      values.specialNeedsEnc = this.cipher.encryptNullable(input.specialNeeds);
    }

    const row = await this.repo.updateVersioned(id, input.rowVersion, {
      ...values,
      ...initialApproval(user),
      approvalNote: null,
    });
    if (!row) throw Errors.staleVersion();
    return { resident: await this.detail(user, year, id), duplicateCandidates: [] };
  }

  async deactivate(user: SessionUser, year: number, id: string, input: ResidentDeactivateInput): Promise<ResidentDetail> {
    const fy = await this.years.assertWritable(year);
    const current = await this.loadOwned(user, fy.id, id);
    if (!current.rr.isActive) throw Errors.conflict('Warga sudah tidak aktif');
    const row = await this.repo.updateVersioned(id, input.rowVersion, {
      isActive: false,
      inactiveReason: input.reason,
      inactiveDate: input.date,
    });
    if (!row) throw Errors.staleVersion();
    return this.detail(user, year, id);
  }

  private async loadOwned(user: SessionUser, fiscalYearId: string, id: string) {
    const j = await this.repo.findJoined(fiscalYearId, id);
    if (!j) throw Errors.notFound('Data warga tidak ditemukan');
    KelurahanScope.assertRowAccess(user, j.rr.kelurahanId);
    return j;
  }
}
