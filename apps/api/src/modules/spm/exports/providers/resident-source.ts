import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { FieldCipher } from '../../../../crypto/field-cipher';
import { DbService } from '../../../../db/db.module';
import { residentBase } from '../../recap/recap-query.builder';

export interface ExportResident {
  fullName: string;
  isFamilyHead: boolean;
  nik: string | null;
  kk: string | null;
  gender: 'L' | 'P';
  birthPlace: string | null;
  birthDate: string | null;
  address: string;
  kelurahan: string;
  kecamatan: string;
  isPoor: boolean;
  hasSpecialNeeds: boolean;
  specialNeeds: string | null;
  ageGroup: 'balita' | 'anak' | 'dewasa' | 'lansia';
  hazardMask: number;
  /** Juga tercatat sebagai aparatur (status kepegawaian selain non-aparatur) pada tahun yang sama. */
  isAparatur: boolean;
  /** Juga tercatat sebagai petugas operasi pada tahun yang sama. */
  isOps: boolean;
}

interface Raw {
  full_name: string;
  is_family_head: boolean;
  nik_enc: Buffer | null;
  kk_enc: Buffer | null;
  gender: 'L' | 'P';
  birth_place: string | null;
  birth_date: string | null;
  address_enc: Buffer;
  kel: string;
  kec: string;
  is_poor: boolean;
  has_special_needs: boolean;
  special_needs_enc: Buffer | null;
  age_group: ExportResident['ageGroup'];
  hazard_mask: number;
  aparatur: boolean;
  ops: boolean;
}

/**
 * Data rincian warga untuk Form 5.A.1/5.A.2: hanya `disetujui` dan aktif (syarat dasar yang sama
 * dengan rekap). Urutan: kecamatan, kelurahan, KK, kepala keluarga dulu, nama.
 */
@Injectable()
export class ResidentSource {
  constructor(
    private readonly dbs: DbService,
    private readonly cipher: FieldCipher,
  ) {}

  async list(fiscalYearId: string, kelurahanId: string | null): Promise<ExportResident[]> {
    const res = await this.dbs.db.execute(sql`
      SELECT p.full_name, r.is_family_head, p.nik_enc, f.kk_enc, p.gender, p.birth_place,
        to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date, r.address_enc, k.name AS kel, c.name AS kec,
        r.is_poor, r.has_special_needs, r.special_needs_enc, r.age_group, r.hazard_mask,
        COALESCE(o.employment_status <> 'non_aparatur', FALSE) AS aparatur, COALESCE(o.is_ops, FALSE) AS ops
      FROM resident_records r
        JOIN persons p ON p.id = r.person_id
        LEFT JOIN families f ON f.id = r.family_id
        JOIN regions k ON k.id = r.kelurahan_id
        JOIN regions c ON c.id = k.parent_id
        LEFT JOIN officer_records o ON o.person_id = r.person_id AND o.fiscal_year_id = r.fiscal_year_id
      WHERE ${residentBase(fiscalYearId, kelurahanId)}
      ORDER BY c.name, k.name, f.kk_last4 NULLS LAST, r.family_id NULLS LAST, r.is_family_head DESC, p.full_name, r.id`);
    return (res.rows as unknown as Raw[]).map((r) => ({
      fullName: r.full_name,
      isFamilyHead: r.is_family_head,
      nik: this.cipher.decryptNullable(r.nik_enc),
      kk: this.cipher.decryptNullable(r.kk_enc),
      gender: r.gender,
      birthPlace: r.birth_place,
      birthDate: r.birth_date,
      address: this.cipher.decrypt(r.address_enc),
      kelurahan: r.kel,
      kecamatan: r.kec,
      isPoor: r.is_poor,
      hasSpecialNeeds: r.has_special_needs,
      specialNeeds: this.cipher.decryptNullable(r.special_needs_enc),
      ageGroup: r.age_group,
      hazardMask: Number(r.hazard_mask),
      isAparatur: Boolean(r.aparatur),
      isOps: Boolean(r.ops),
    }));
  }
}
