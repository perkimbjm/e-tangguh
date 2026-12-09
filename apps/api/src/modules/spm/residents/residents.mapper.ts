import type { ResidentDetail, ResidentListItem } from '@etangguh/shared';
import type { FieldCipher } from '../../../crypto/field-cipher';
import { maskId16 } from '../../persons/nik';
import type { JoinedResident } from './residents.repository';

/** Bentuk daftar: hanya 4 digit terakhir NIK/KK; tanpa alamat/ekonomi/kebutuhan khusus. */
export function toListItem(j: JoinedResident): ResidentListItem {
  const r = j.rr;
  return {
    id: r.id,
    personId: r.personId,
    fullName: j.fullName,
    nikMasked: maskId16(j.nikLast4),
    noNik: j.nikLast4 === null,
    kkMasked: maskId16(j.kkLast4),
    isFamilyHead: r.isFamilyHead,
    gender: j.gender,
    kelurahanId: r.kelurahanId,
    kelurahanName: j.kelurahanName,
    rw: r.rw,
    rt: r.rt,
    ageGroup: r.ageGroup,
    hazardMask: r.hazardMask,
    approvalStatus: r.approvalStatus,
    isActive: r.isActive,
    rowVersion: r.rowVersion,
  };
}

/** Bentuk rincian: mendekripsi NIK, KK, alamat, jenis kebutuhan khusus. Wajib diaudit. */
export function toDetail(j: JoinedResident, cipher: FieldCipher): ResidentDetail {
  const r = j.rr;
  return {
    ...toListItem(j),
    nik: cipher.decryptNullable(j.nikEnc),
    noNikReason: j.noNikReason,
    kk: cipher.decryptNullable(j.kkEnc),
    birthPlace: j.birthPlace,
    birthDate: j.birthDate,
    address: cipher.decrypt(r.addressEnc),
    isPoor: r.isPoor,
    hasSpecialNeeds: r.hasSpecialNeeds,
    specialNeeds: cipher.decryptNullable(r.specialNeedsEnc),
    ageGroupOverrideReason: r.ageGroupOverrideReason,
    inactiveReason: r.inactiveReason,
    inactiveDate: r.inactiveDate,
    approvalNote: r.approvalNote,
    source: r.source,
    sourceDate: r.sourceDate,
    importBatchId: r.importBatchId,
  };
}
