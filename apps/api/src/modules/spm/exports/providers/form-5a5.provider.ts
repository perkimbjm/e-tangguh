import { EMPLOYMENT_STATUSES, form5A5 } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { FieldCipher } from '../../../../crypto/field-cipher';
import { DbService } from '../../../../db/db.module';
import type { FiscalYearRow } from '../../../../db/schema';
import { computeAgeGroup } from '../../residents/residents.service';
import type { ExportSheet } from '../export-types';

interface Raw {
  full_name: string;
  nik_enc: Buffer | null;
  kk_enc: Buffer | null;
  gender: 'L' | 'P';
  birth_place: string | null;
  birth_date: string | null;
  address_enc: Buffer | null;
  kel: string | null;
  kec: string | null;
  is_poor: boolean | null;
  has_special_needs: boolean | null;
  special_needs_enc: Buffer | null;
  age_group: string | null;
  employment_status: string;
  certifications: string | null;
  is_trc_klb: boolean;
  is_trc_pdb: boolean;
  is_ppe: boolean;
  post_type: 'posko' | 'pos_lapangan' | null;
  note: string | null;
}

function ddmmyyyy(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const yesNo = (v: boolean | null, yes: string, no: string) => (v === null ? '' : v ? yes : no);

/**
 * Form 5.A.5 dari `officer_records`. Data diri dari `persons`; alamat, ekonomi, kebutuhan khusus,
 * KK, dan kelurahan tinggal dari catatan warga tahun yang sama bila ada, selain itu dari kolom
 * cadangan petugas (kelurahan = kelurahan tugas). Kolom 14 = kelompok umur selain dewasa.
 */
@Injectable()
export class OfficerSource {
  constructor(
    private readonly dbs: DbService,
    private readonly cipher: FieldCipher,
  ) {}

  async sheet(fy: FiscalYearRow): Promise<ExportSheet> {
    const res = await this.dbs.db.execute(sql`
      SELECT p.full_name, p.nik_enc, COALESCE(fr.kk_enc, fo.kk_enc) AS kk_enc, p.gender, p.birth_place,
        to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date,
        COALESCE(r.address_enc, o.address_enc) AS address_enc,
        COALESCE(kr.name, ko.name) AS kel, COALESCE(cr.name, co.name) AS kec,
        COALESCE(r.is_poor, o.is_poor) AS is_poor,
        COALESCE(r.has_special_needs, o.has_special_needs) AS has_special_needs,
        CASE WHEN r.id IS NOT NULL THEN r.special_needs_enc ELSE o.special_needs_enc END AS special_needs_enc,
        r.age_group, o.employment_status, o.certifications, o.is_trc_klb, o.is_trc_pdb, o.is_ppe, o.post_type, o.note
      FROM officer_records o
        JOIN persons p ON p.id = o.person_id
        LEFT JOIN resident_records r ON r.person_id = o.person_id AND r.fiscal_year_id = o.fiscal_year_id AND r.is_active
        LEFT JOIN families fr ON fr.id = r.family_id
        LEFT JOIN families fo ON fo.id = o.family_id
        LEFT JOIN regions kr ON kr.id = r.kelurahan_id LEFT JOIN regions cr ON cr.id = kr.parent_id
        LEFT JOIN regions ko ON ko.id = o.duty_kelurahan_id LEFT JOIN regions co ON co.id = ko.parent_id
      WHERE o.fiscal_year_id = ${fy.id}
      ORDER BY kec NULLS LAST, kel NULLS LAST, p.full_name, o.id`);
    const rows = (res.rows as unknown as Raw[]).map((r, i) => {
      const age = r.age_group ?? (r.birth_date ? computeAgeGroup(fy, r.birth_date) : null);
      return [
        i + 1,
        r.full_name,
        this.cipher.decryptNullable(r.nik_enc) ?? '',
        this.cipher.decryptNullable(r.kk_enc) ?? '',
        r.gender,
        r.birth_place ?? '',
        ddmmyyyy(r.birth_date),
        this.cipher.decryptNullable(r.address_enc) ?? '',
        r.kel ?? '',
        r.kec ?? '',
        yesNo(r.is_poor, 'miskin', 'tidak miskin'),
        yesNo(r.has_special_needs, 'ya', 'tidak'),
        this.cipher.decryptNullable(r.special_needs_enc) ?? '',
        age === null ? '' : age === 'dewasa' ? '' : age.charAt(0).toUpperCase() + age.slice(1),
        ...EMPLOYMENT_STATUSES.map((s) => (r.employment_status === s ? true : null)),
        r.certifications ?? '',
        r.is_trc_klb || null,
        r.is_trc_pdb || null,
        r.is_ppe || null,
        r.post_type === 'posko' || null,
        r.post_type === 'pos_lapangan' || null,
        r.note ?? '',
      ];
    });
    return {
      form: form5A5,
      notes: rows.length ? [] : ['Belum ada petugas tercatat pada tahun ini.'],
      rows,
    };
  }
}
