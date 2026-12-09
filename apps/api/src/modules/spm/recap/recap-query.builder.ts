import type { CellDefinition, RecapPredicate } from '@etangguh/shared';
import { type SQL, sql } from 'drizzle-orm';

/**
 * Menerjemahkan predikat sel menjadi klausa SQL. Klausa yang SAMA dipakai untuk agregat dan
 * untuk penelusuran baris, sehingga jumlah baris penelusuran = nilai sel.
 * Alias: `r` = resident_records, `z` = hazard_zones, `o` = officer_records.
 */

/** Syarat dasar setiap rekap warga: tahun, sudah disetujui, aktif, dan cakupan kelurahan. */
export function residentBase(fiscalYearId: string, scopeKelurahanId: string | null): SQL {
  return sql.join(
    [
      sql`r.fiscal_year_id = ${fiscalYearId}`,
      sql`r.approval_status = 'disetujui'`,
      sql`r.is_active`,
      ...(scopeKelurahanId ? [sql`r.kelurahan_id = ${scopeKelurahanId}`] : []),
    ],
    sql` AND `,
  );
}

export function zoneBase(fiscalYearId: string, scopeKelurahanId: string | null): SQL {
  return sql.join(
    [sql`z.fiscal_year_id = ${fiscalYearId}`, ...(scopeKelurahanId ? [sql`z.kelurahan_id = ${scopeKelurahanId}`] : [])],
    sql` AND `,
  );
}

function kelurahanCol(alias: 'r' | 'z'): SQL {
  return alias === 'r' ? sql`r.kelurahan_id` : sql`z.kelurahan_id`;
}

/** Predikat sel → klausa (tanpa syarat dasar). Selalu menghasilkan ekspresi boolean sah. */
export function predicateSql(p: RecapPredicate, alias: 'r' | 'z'): SQL {
  const parts: SQL[] = [];
  const mask = alias === 'r' ? sql`r.hazard_mask` : sql`z.hazard_mask`;
  if (p.kelurahanId) parts.push(sql`${kelurahanCol(alias)} = ${p.kelurahanId}`);
  if (p.kecamatanId) parts.push(sql`${kelurahanCol(alias)} IN (SELECT id FROM regions WHERE parent_id = ${p.kecamatanId})`);
  if (p.hazardMask !== undefined) parts.push(sql`${mask} = ${p.hazardMask}`);
  if (p.hazardBit !== undefined) parts.push(sql`(${mask} & ${1 << p.hazardBit}) <> 0`);
  if (alias === 'r' && p.hasSpecialNeeds) parts.push(sql`r.has_special_needs`);
  if (alias === 'r' && p.vulnerableAge) parts.push(sql`r.age_group <> 'dewasa'`);
  return parts.length ? sql.join(parts, sql` AND `) : sql`TRUE`;
}

/** Ekspresi agregat satu sel warga, dipakai di `SELECT ... FROM resident_records r WHERE <dasar>`. */
export function residentAggregate(cell: CellDefinition): SQL {
  const where = predicateSql(cell.predicate, 'r');
  switch (cell.measure) {
    case 'jiwa':
      return sql`count(*) FILTER (WHERE ${where})`;
    case 'kk':
      return sql`count(DISTINCT r.family_id) FILTER (WHERE ${where})`;
    case 'kk_miskin':
      return sql`count(DISTINCT r.family_id) FILTER (WHERE ${where} AND r.is_family_head AND r.is_poor)`;
    case 'kk_variasi':
      return sql`count(DISTINCT r.family_id::text || ':' || r.hazard_mask) FILTER (WHERE ${where})`;
    default:
      throw new Error(`Ukuran ${cell.measure} bukan ukuran warga`);
  }
}

/** Syarat dasar rekap petugas: tahun dan cakupan kelurahan tugas. */
export function officerBase(fiscalYearId: string, scopeKelurahanId: string | null): SQL {
  return sql.join(
    [sql`o.fiscal_year_id = ${fiscalYearId}`, ...(scopeKelurahanId ? [sql`o.duty_kelurahan_id = ${scopeKelurahanId}`] : [])],
    sql` AND `,
  );
}

const ROLE_SQL: Record<string, SQL> = {
  trc_pdb: sql`o.is_trc_pdb`,
  trc_klb: sql`o.is_trc_klb`,
  ppe: sql`o.is_ppe`,
  operasi: sql`o.is_ops`,
  any: sql`(o.is_trc_pdb OR o.is_trc_klb OR o.is_ppe OR o.is_ops)`,
  relawan: sql`o.position = 'relawan'`,
};

/** Predikat sel petugas → klausa. */
export function officerPredicateSql(p: RecapPredicate, fiscalYearId: string): SQL {
  const parts: SQL[] = [];
  if (p.kelurahanId) parts.push(sql`o.duty_kelurahan_id = ${p.kelurahanId}`);
  if (p.kecamatanId) parts.push(sql`o.duty_kelurahan_id IN (SELECT id FROM regions WHERE parent_id = ${p.kecamatanId})`);
  if (p.hazardBit !== undefined) parts.push(sql`(o.hazard_mask & ${1 << p.hazardBit}) <> 0`);
  if (p.inZone) {
    parts.push(sql`o.duty_kelurahan_id IN (SELECT kelurahan_id FROM hazard_zones WHERE fiscal_year_id = ${fiscalYearId})`);
  }
  if (p.officerTag) {
    const [kind, value] = p.officerTag.split(':') as [string, string];
    if (kind === 'employment') parts.push(sql`o.employment_status = ${value}`);
    else if (kind === 'role' && ROLE_SQL[value]) parts.push(ROLE_SQL[value]);
    else throw new Error(`Penanda petugas tidak dikenal: ${p.officerTag}`);
  }
  return parts.length ? sql.join(parts, sql` AND `) : sql`TRUE`;
}
