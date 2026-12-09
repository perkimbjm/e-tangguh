import {
  employmentFor,
  type OfficerCreateInput,
  type OfficerDto,
  type OfficerListQuery,
  type OfficerUpdateInput,
  type SessionUser,
  toMask,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../common/errors/api-exception';
import { FieldCipher } from '../../../crypto/field-cipher';
import type { FiscalYearRow } from '../../../db/schema';
import { PersonsService } from '../../persons/persons.service';
import { RegionsRepository } from '../../regions/regions.repository';
import { FiscalYearsService } from '../fiscal-years/fiscal-years.service';
import { type NewOfficer, OfficersRepository } from './officers.repository';
import { VolunteerSource } from './volunteer-source';

type Assignment = Omit<OfficerUpdateInput, 'rowVersion'>;

@Injectable()
export class OfficersService {
  constructor(
    private readonly repo: OfficersRepository,
    private readonly years: FiscalYearsService,
    private readonly persons: PersonsService,
    private readonly regions: RegionsRepository,
    private readonly cipher: FieldCipher,
    private readonly volunteers: VolunteerSource,
  ) {}

  async list(year: number, q: OfficerListQuery): Promise<OfficerDto[]> {
    const fy = await this.years.get(year);
    return this.repo.list(fy.id, q);
  }

  /** Kolom petugas dari isian; status kepegawaian diturunkan dari jabatan. */
  async values(a: Assignment, actorId: string): Promise<Omit<NewOfficer, 'fiscalYearId' | 'personId'>> {
    for (const [field, id] of [
      ['dutyKelurahanId', a.dutyKelurahanId],
      ['postKelurahanId', a.postKelurahanId],
    ] as const) {
      if (!id) continue;
      const r = await this.regions.findById(id);
      if (!r || r.level !== 'kelurahan') throw Errors.validation({ [field]: 'Kelurahan tidak ditemukan' });
    }
    return {
      position: a.position,
      employmentStatus: employmentFor(a.position, a.employmentStatus)!,
      dutyKelurahanId: a.dutyKelurahanId ?? null,
      certifications: a.certifications ?? null,
      isTrcKlb: a.isTrcKlb,
      isTrcPdb: a.isTrcPdb,
      isPpe: a.isPpe,
      isOps: a.isOps,
      postType: a.postType ?? null,
      postKelurahanId: a.postType ? (a.postKelurahanId ?? null) : null,
      hazardMask: toMask(a.hazards ?? []),
      note: a.note ?? null,
      addressEnc: a.address ? this.cipher.encrypt(a.address) : null,
      isPoor: a.isPoor ?? null,
      hasSpecialNeeds: a.hasSpecialNeeds ?? null,
      specialNeedsEnc: a.hasSpecialNeeds && a.specialNeeds ? this.cipher.encrypt(a.specialNeeds) : null,
      createdBy: actorId,
    };
  }

  async create(user: SessionUser, year: number, input: OfficerCreateInput): Promise<OfficerDto> {
    const fy = await this.years.assertWritable(year);
    const identity = { fullName: input.fullName, gender: input.gender, birthPlace: input.birthPlace, birthDate: input.birthDate };
    const person = input.nik
      ? (await this.persons.findOrCreateByNik(input.nik, identity, user.id)).person
      : (await this.persons.createWithoutNik(identity, input.noNikReason!, user.id)).person;
    const family = input.kk ? (await this.persons.findOrCreateFamily(input.kk, user.id)).family : null;
    return this.insertFor(fy, person.id, { ...(await this.values(input, user.id)), familyId: family?.id ?? null });
  }

  /** Relawan terverifikasi → petugas non-aparatur; data diri dan sertifikasi dari modul relawan. */
  async fromVolunteer(user: SessionUser, year: number, volunteerId: string, input: Assignment): Promise<OfficerDto> {
    const fy = await this.years.assertWritable(year);
    const v = await this.volunteers.getVerified(volunteerId);
    const values = await this.values({ ...input, position: input.position ?? 'relawan' }, user.id);
    return this.insertFor(fy, v.personId, { ...values, volunteerId, certifications: values.certifications ?? v.certifications });
  }

  private async insertFor(fy: FiscalYearRow, personId: string, values: Omit<NewOfficer, 'fiscalYearId' | 'personId'>): Promise<OfficerDto> {
    const row = await this.repo.insert({ ...values, fiscalYearId: fy.id, personId });
    if (!row) throw Errors.conflict('Orang ini sudah tercatat sebagai petugas pada tahun anggaran ini');
    return (await this.repo.findDto(fy.id, row.id))!;
  }

  async update(user: SessionUser, year: number, id: string, input: OfficerUpdateInput): Promise<OfficerDto> {
    const fy = await this.years.assertWritable(year);
    const existing = await this.repo.findById(fy.id, id);
    if (!existing) throw Errors.notFound('Petugas tidak ditemukan');
    const { createdBy: _c, ...values } = await this.values(input, user.id);
    const row = await this.repo.update(id, input.rowVersion, values);
    if (!row) throw Errors.staleVersion();
    return (await this.repo.findDto(fy.id, id))!;
  }

  async remove(year: number, id: string): Promise<{ id: string }> {
    const fy = await this.years.assertWritable(year);
    if (!(await this.repo.findById(fy.id, id))) throw Errors.notFound('Petugas tidak ditemukan');
    await this.repo.remove(id);
    return { id };
  }
}
