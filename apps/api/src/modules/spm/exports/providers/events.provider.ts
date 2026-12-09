import {
  emergencyStatus,
  EMPLOYMENT_STATUSES,
  form5A9,
  form5A10,
  form5A11,
  form5A12,
  type FormDefinition,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { FieldCipher } from '../../../../crypto/field-cipher';
import { DbService } from '../../../../db/db.module';
import type { FiscalYearRow } from '../../../../db/schema';
import { computeAgeGroup } from '../../residents/residents.service';
import type { CellOut, ExportSheet } from '../export-types';

const WITA = 'Asia/Makassar';
const dateIntl = new Intl.DateTimeFormat('en-GB', {
  timeZone: WITA,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const timeIntl = new Intl.DateTimeFormat('en-GB', {
  timeZone: WITA,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
// Driver dapat mengembalikan timestamptz sebagai Date atau string: normalkan dulu.
const dateFmt = { format: (d: Date | string) => dateIntl.format(new Date(d)) };
const timeFmt = { format: (d: Date | string) => timeIntl.format(new Date(d)) };
const STATUS_ORDER = ['meninggal', 'hilang', 'medis_darurat', 'medis_lanjut', 'selamat'] as const;

function ddmmyyyy(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
const yesNo = (v: boolean | null, yes: string, no: string) => (v === null ? '' : v ? yes : no);
const capital = (s: string | null) =>
  !s || s === 'dewasa' ? '' : s.charAt(0).toUpperCase() + s.slice(1);

interface EventRow {
  id: string;
  name: string;
  occurred_at: Date;
  reported_at: Date;
  location_text: string;
  emergency_declared_at: Date | null;
}

/** Data diri seragam (persons + catatan warga tahun yang sama, lalu kolom cadangan petugas). */
interface PersonRaw {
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
  is_resident: boolean;
}

const PERSON_COLS = sql`p.full_name, p.nik_enc, p.gender, p.birth_place, to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date,
  (r.id IS NOT NULL) AS is_resident, r.age_group, kr.name AS kel_r, cr.name AS kec_r`;
const RESIDENT_JOIN = (personCol: ReturnType<typeof sql>, fyCol: ReturnType<typeof sql>) => sql`
  LEFT JOIN resident_records r ON r.person_id = ${personCol} AND r.fiscal_year_id = ${fyCol} AND r.is_active
  LEFT JOIN families fr ON fr.id = r.family_id
  LEFT JOIN regions kr ON kr.id = r.kelurahan_id LEFT JOIN regions cr ON cr.id = kr.parent_id`;

/**
 * Penyedia Form 5.A.9-5.A.12. Formulir per kejadian (5.A.9-5.A.11) menghasilkan satu lembar per
 * kejadian; tahun tanpa kejadian menghasilkan satu lembar kosong berketerangan "nihil".
 */
@Injectable()
export class EventsExportSource {
  constructor(
    private readonly dbs: DbService,
    private readonly cipher: FieldCipher,
  ) {}

  private async query<T>(q: ReturnType<typeof sql>): Promise<T[]> {
    return (await this.dbs.db.execute(q)).rows as unknown as T[];
  }

  private events(fy: FiscalYearRow, eventId?: string) {
    return this.query<EventRow>(sql`
      SELECT id, name, occurred_at, reported_at, location_text, emergency_declared_at FROM disaster_events
      WHERE fiscal_year_id = ${fy.id} ${eventId ? sql`AND id = ${eventId}` : sql``} ORDER BY occurred_at, id`);
  }

  async sheets(fy: FiscalYearRow, formCode: string, eventId?: string): Promise<ExportSheet[]> {
    if (formCode === '5.A.12') return [await this.form5A12(fy)];
    const events = await this.events(fy, eventId);
    const form = formCode === '5.A.9' ? form5A9 : formCode === '5.A.10' ? form5A10 : form5A11;
    if (events.length === 0)
      return [
        { form, rows: [], notes: ['Nihil: tidak ada kejadian bencana pada tahun anggaran ini.'] },
      ];
    const out: ExportSheet[] = [];
    for (const [i, e] of events.entries()) {
      const rows =
        formCode === '5.A.9'
          ? await this.rows5A9(fy, e.id)
          : formCode === '5.A.10'
            ? await this.rows5A10(fy, e.id)
            : await this.rows5A11(fy, e.id);
      out.push(this.eventSheet(form, e, rows, i, formCode === '5.A.10'));
    }
    return out;
  }

  private eventSheet(
    form: FormDefinition,
    e: EventRow,
    rows: CellOut[][],
    i: number,
    withDisplacedNote: boolean,
  ): ExportSheet {
    const notes = rows.length ? [] : ['Nihil.'];
    if (withDisplacedNote) {
      notes.push(
        'Status pengungsi tidak memiliki kolom tersendiri pada kepala formulir; dicatat di sistem dan perlu konfirmasi BPBD.',
      );
    }
    return {
      form,
      rows,
      notes,
      titleSuffix: `KEJADIAN: ${e.name} (${dateFmt.format(e.occurred_at)})`,
      sheetName: `${form.formCode} K${i + 1} ${e.name}`.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
    };
  }

  private person(r: PersonRaw, fy: FiscalYearRow): CellOut[] {
    const age = r.age_group ?? (r.birth_date ? computeAgeGroup(fy, r.birth_date) : null);
    return [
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
      capital(age),
    ];
  }

  private async rows5A9(fy: FiscalYearRow, eventId: string): Promise<CellOut[][]> {
    const raw = await this.query<PersonRaw & { kel_r: string | null; kec_r: string | null }>(sql`
      SELECT ${PERSON_COLS}, fr.kk_enc, r.address_enc, r.is_poor, r.has_special_needs, r.special_needs_enc
      FROM affected_persons a JOIN persons p ON p.id = a.person_id ${RESIDENT_JOIN(sql`a.person_id`, sql`a.fiscal_year_id`)}
      WHERE a.event_id = ${eventId} ORDER BY p.full_name, a.id`);
    return raw.map((r, i) => [i + 1, ...this.person({ ...r, kel: r.kel_r, kec: r.kec_r }, fy)]);
  }

  private async rows5A10(fy: FiscalYearRow, eventId: string): Promise<CellOut[][]> {
    const raw = await this.query<
      PersonRaw & {
        kel_r: string | null;
        kec_r: string | null;
        status: string;
        employment_status: string | null;
        is_trc_klb: boolean | null;
        is_trc_pdb: boolean | null;
        is_ppe: boolean | null;
        is_ops: boolean | null;
      }
    >(sql`
      SELECT ${PERSON_COLS}, fr.kk_enc, a.status, o.employment_status, o.is_trc_klb, o.is_trc_pdb, o.is_ppe, o.is_ops
      FROM affected_persons a JOIN persons p ON p.id = a.person_id ${RESIDENT_JOIN(sql`a.person_id`, sql`a.fiscal_year_id`)}
        LEFT JOIN officer_records o ON o.person_id = a.person_id AND o.fiscal_year_id = a.fiscal_year_id
      WHERE a.event_id = ${eventId} ORDER BY p.full_name, a.id`);
    return raw.map((r, i) => [
      i + 1,
      r.full_name,
      this.cipher.decryptNullable(r.nik_enc) ?? '',
      this.cipher.decryptNullable(r.kk_enc) ?? '',
      r.gender,
      r.kel_r ?? '',
      r.kec_r ?? '',
      ...STATUS_ORDER.map((s) => r.status === s || null),
      r.is_resident || null,
      (r.employment_status !== null && r.employment_status !== 'non_aparatur') || null,
      r.is_trc_klb || null,
      r.is_trc_pdb || null,
      r.is_ppe || null,
      r.is_ops || null,
    ]);
  }

  private async rows5A11(fy: FiscalYearRow, eventId: string): Promise<CellOut[][]> {
    const raw = await this.query<
      PersonRaw & {
        kel_r: string | null;
        kec_r: string | null;
        kel_o: string | null;
        kec_o: string | null;
        employment_status: string;
        certifications: string | null;
        is_trc_klb: boolean;
        is_trc_pdb: boolean;
        is_ppe: boolean;
        is_ops: boolean;
        post_type: string | null;
        post_kec: string | null;
        post_kel: string | null;
      }
    >(sql`
      SELECT ${PERSON_COLS}, COALESCE(fr.kk_enc, fo.kk_enc) AS kk_enc, COALESCE(r.address_enc, o.address_enc) AS address_enc,
        COALESCE(r.is_poor, o.is_poor) AS is_poor, COALESCE(r.has_special_needs, o.has_special_needs) AS has_special_needs,
        CASE WHEN r.id IS NOT NULL THEN r.special_needs_enc ELSE o.special_needs_enc END AS special_needs_enc,
        ko.name AS kel_o, co.name AS kec_o, o.employment_status, o.certifications,
        eo.is_trc_klb, eo.is_trc_pdb, eo.is_ppe, eo.is_ops, eo.post_type, pk.name AS post_kec, pl.name AS post_kel
      FROM event_officers eo JOIN officer_records o ON o.id = eo.officer_record_id JOIN persons p ON p.id = o.person_id
        ${RESIDENT_JOIN(sql`o.person_id`, sql`o.fiscal_year_id`)}
        LEFT JOIN families fo ON fo.id = o.family_id
        LEFT JOIN regions ko ON ko.id = o.duty_kelurahan_id LEFT JOIN regions co ON co.id = ko.parent_id
        LEFT JOIN regions pk ON pk.id = eo.post_kecamatan_id LEFT JOIN regions pl ON pl.id = eo.post_kelurahan_id
      WHERE eo.event_id = ${eventId} ORDER BY p.full_name, eo.id`);
    return raw.map((r, i) => {
      const p = this.person({ ...r, kel: r.kel_r ?? r.kel_o, kec: r.kec_r ?? r.kec_o }, fy);
      const lapangan = r.post_type === 'pos_lapangan';
      return [
        i + 1,
        ...p.slice(0, 9), // nama s.d. kecamatan (kolom 2-10)
        ...EMPLOYMENT_STATUSES.map((s) => r.employment_status === s || null),
        r.certifications ?? '',
        r.is_trc_klb || null,
        r.is_trc_pdb || null,
        r.is_ppe || null,
        r.is_ops || null,
        r.post_type === 'posko' || null,
        lapangan ? (r.post_kec ?? '') : '',
        lapangan ? (r.post_kel ?? '') : '',
      ];
    });
  }

  private async form5A12(fy: FiscalYearRow): Promise<ExportSheet> {
    const events = await this.events(fy);
    const rows = events.map((e, i) => {
      const st = emergencyStatus(e.reported_at, e.emergency_declared_at);
      return [
        i + 1,
        e.name,
        dateFmt.format(e.occurred_at),
        timeFmt.format(e.occurred_at),
        timeFmt.format(e.reported_at),
        e.location_text,
        st === 'tidak_dikeluarkan' || null,
        st === 'kurang_24_jam' || null,
        st === 'lebih_24_jam' || null,
      ];
    });
    return {
      form: form5A12,
      rows,
      notes: rows.length
        ? ['Waktu dalam WITA. Status darurat ≤ 24 jam dihitung dari waktu laporan diterima.']
        : ['Nihil: tidak ada kejadian bencana pada tahun anggaran ini.'],
    };
  }
}
