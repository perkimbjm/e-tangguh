import type { SessionUser } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { FieldCipher } from '../../../crypto/field-cipher';
import type { FiscalYearRow, ImportBatchRow } from '../../../db/schema';
import { PersonsService } from '../../persons/persons.service';
import { ResidentsRepository } from '../residents/residents.repository';
import { computeAgeGroup, initialApproval } from '../residents/residents.service';
import type { HazardImportRow, ResidentImportRow, ValidatedRow } from './import-validator';

/** Menulis baris impor yang lolos validasi menjadi persons/families/resident_records. */
@Injectable()
export class ResidentImportWriter {
  constructor(
    private readonly persons: PersonsService,
    private readonly residents: ResidentsRepository,
    private readonly cipher: FieldCipher,
  ) {}

  async write(user: SessionUser, fy: FiscalYearRow, batch: ImportBatchRow, rows: ValidatedRow[]): Promise<void> {
    const source = `Impor Form ${batch.formCode}`;
    const sourceDate = batch.createdAt.toISOString().slice(0, 10);
    for (const r of rows) {
      if (r.outcome !== 'baru' && r.outcome !== 'berubah') continue;
      if (batch.formCode === '5.A.2') {
        const n = r.normalized as HazardImportRow;
        await this.residents.updateVersionless(r.targetId!, {
          hazardMask: n.hazardMask,
          hazardSource: 'impor',
          importBatchId: batch.id,
          ...initialApproval(user),
          approvalNote: null,
        });
        continue;
      }
      const n = r.normalized as ResidentImportRow;
      const common = {
        kelurahanId: n.kelurahanId,
        rw: n.rw,
        rt: n.rt,
        hazardZoneId: n.hazardZoneId,
        addressEnc: this.cipher.encrypt(n.address),
        isPoor: n.isPoor,
        hasSpecialNeeds: n.hasSpecialNeeds,
        specialNeedsEnc: n.hasSpecialNeeds ? this.cipher.encryptNullable(n.specialNeeds) : null,
        isFamilyHead: n.isFamilyHead,
        importBatchId: batch.id,
        source,
        sourceDate,
        ...initialApproval(user),
        approvalNote: null,
      };
      if (r.outcome === 'berubah') {
        const current = await this.residents.findById(r.targetId!);
        const family = n.kk ? (await this.persons.findOrCreateFamily(n.kk, user.id, n.isFamilyHead ? current!.personId : null)).family : null;
        // Koreksi jenis kerawanan per warga dipertahankan kecuali kawasan berubah.
        const zoneChanged = current!.hazardZoneId !== n.hazardZoneId;
        await this.residents.updateVersionless(r.targetId!, {
          ...common,
          familyId: family?.id ?? null,
          ...(zoneChanged ? { hazardMask: n.zoneMask, hazardSource: 'kawasan' as const } : {}),
        });
        continue;
      }
      const identity = { fullName: n.fullName, gender: n.gender, birthPlace: n.birthPlace, birthDate: n.birthDate };
      let person;
      if (n.nik) person = (await this.persons.findOrCreateByNik(n.nik, identity, user.id)).person;
      else {
        const fam = n.kk ? (await this.persons.findOrCreateFamily(n.kk, user.id)).family : null;
        person = (await this.persons.createWithoutNik(identity, n.noNikReason!, user.id, fam?.id)).person;
      }
      const family = n.kk ? (await this.persons.findOrCreateFamily(n.kk, user.id, n.isFamilyHead ? person.id : null)).family : null;
      await this.residents.insert({
        ...common,
        fiscalYearId: fy.id,
        personId: person.id,
        familyId: family?.id ?? null,
        ageGroup: computeAgeGroup(fy, person.birthDate ?? n.birthDate),
        hazardMask: n.zoneMask,
        createdBy: user.id,
      });
    }
  }
}
