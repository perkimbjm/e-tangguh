import {
  type CellDefinition,
  POSITION_LABEL,
  type OfficerPosition,
  type RecapDrillRow,
  type RecapKelurahan,
  variationLabel,
} from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DbService } from '../../../db/db.module';
import { maskId16 } from '../../persons/nik';
import { fastAggregateSql, isFastCell } from './recap-fast-path';
import {
  officerBase,
  officerPredicateSql,
  predicateSql,
  residentAggregate,
  residentBase,
  zoneBase,
} from './recap-query.builder';

const CHUNK = 250;

@Injectable()
export class RecapRepository {
  constructor(private readonly dbs: DbService) {}

  private async rows<T>(q: ReturnType<typeof sql>): Promise<T[]> {
    const res = await this.dbs.db.execute(q);
    return res.rows as T[];
  }

  /** Kelurahan yang memiliki kawasan rawan pada tahun itu, urut kecamatan lalu kelurahan. */
  kelurahanInZones(fiscalYearId: string, scope: string | null): Promise<RecapKelurahan[]> {
    return this.rows<RecapKelurahan>(sql`
      SELECT DISTINCT k.id, k.name, c.id AS "kecamatanId", c.name AS "kecamatanName"
      FROM hazard_zones z JOIN regions k ON k.id = z.kelurahan_id JOIN regions c ON c.id = k.parent_id
      WHERE ${zoneBase(fiscalYearId, scope)}
      ORDER BY c.name, k.name`);
  }

  async variations(fiscalYearId: string, scope: string | null): Promise<number[]> {
    const rows = await this.rows<{ m: number }>(sql`
      SELECT DISTINCT r.hazard_mask AS m FROM resident_records r WHERE ${residentBase(fiscalYearId, scope)} ORDER BY 1`);
    return rows.map((x) => Number(x.m));
  }

  /** Nilai seluruh sel warga dan kawasan; kunci = `${rowKey}|${colKey}`. */
  async aggregate(
    fiscalYearId: string,
    scope: string | null,
    cells: CellDefinition[],
  ): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const fast = cells.filter(isFastCell);
    if (fast.length) {
      const rows = await this.rows<{ i: number; n: string | null }>(
        fastAggregateSql(fiscalYearId, scope, fast),
      );
      for (const r of rows) {
        const c = fast[Number(r.i)]!;
        out.set(`${c.rowKey}|${c.colKey}`, Number(r.n ?? 0)); // NULL = sel tanpa baris penyusun
      }
    }
    const resident = cells.filter((c) => c.source === 'resident' && !isFastCell(c));
    for (let i = 0; i < resident.length; i += CHUNK) {
      const part = resident.slice(i, i + CHUNK);
      const cols = sql.join(
        part.map((c, j) => sql`${residentAggregate(c)} AS ${sql.raw(`c${j}`)}`),
        sql`, `,
      );
      const [row] = await this.rows<Record<string, string>>(
        sql`SELECT ${cols} FROM resident_records r WHERE ${residentBase(fiscalYearId, scope)}`,
      );
      part.forEach((c, j) => out.set(`${c.rowKey}|${c.colKey}`, Number(row?.[`c${j}`] ?? 0)));
    }
    for (const c of cells.filter((x) => x.source === 'hazard_zone')) {
      const [row] = await this.rows<{ n: string }>(sql`
        SELECT count(DISTINCT z.kelurahan_id) AS n FROM hazard_zones z
        WHERE ${zoneBase(fiscalYearId, scope)} AND ${predicateSql(c.predicate, 'z')}`);
      out.set(`${c.rowKey}|${c.colKey}`, Number(row?.n ?? 0));
    }
    const officer = cells.filter((c) => c.source === 'officer');
    for (let i = 0; i < officer.length; i += CHUNK) {
      const part = officer.slice(i, i + CHUNK);
      const cols = sql.join(
        part.map(
          (c, j) =>
            sql`count(*) FILTER (WHERE ${officerPredicateSql(c.predicate, fiscalYearId)}) AS ${sql.raw(`c${j}`)}`,
        ),
        sql`, `,
      );
      const [row] = await this.rows<Record<string, string>>(
        sql`SELECT ${cols} FROM officer_records o WHERE ${officerBase(fiscalYearId, scope)}`,
      );
      part.forEach((c, j) => out.set(`${c.rowKey}|${c.colKey}`, Number(row?.[`c${j}`] ?? 0)));
    }
    return out;
  }

  /** Baris penyusun satu sel. NIK/KK hanya 4 digit terakhir. */
  async drill(
    fiscalYearId: string,
    scope: string | null,
    cell: CellDefinition,
  ): Promise<RecapDrillRow[]> {
    if (cell.source === 'officer') {
      const rows = await this.rows<{
        id: string;
        full_name: string;
        position: OfficerPosition;
        kel: string | null;
      }>(sql`
        SELECT o.id, p.full_name, o.position, k.name AS kel
        FROM officer_records o JOIN persons p ON p.id = o.person_id LEFT JOIN regions k ON k.id = o.duty_kelurahan_id
        WHERE ${officerBase(fiscalYearId, scope)} AND ${officerPredicateSql(cell.predicate, fiscalYearId)}
        ORDER BY k.name, p.full_name, o.id`);
      return rows.map((r) => ({
        kind: 'petugas',
        id: r.id,
        fullName: r.full_name,
        position: POSITION_LABEL[r.position],
        kelurahanName: r.kel,
      }));
    }
    const where = sql`${residentBase(fiscalYearId, scope)} AND ${predicateSql(cell.predicate, 'r')}`;
    if (cell.source === 'hazard_zone') {
      const rows = await this.rows<{ id: string; name: string }>(sql`
        SELECT DISTINCT k.id, k.name FROM hazard_zones z JOIN regions k ON k.id = z.kelurahan_id
        WHERE ${zoneBase(fiscalYearId, scope)} AND ${predicateSql(cell.predicate, 'z')} ORDER BY k.name`);
      return rows.map((r) => ({ kind: 'kelurahan', id: r.id, name: r.name }));
    }
    if (cell.measure === 'jiwa') {
      const rows = await this.rows<{
        id: string;
        full_name: string;
        nik_last4: string | null;
        kel: string;
        rw: string;
        rt: string;
      }>(sql`
        SELECT r.id, p.full_name, p.nik_last4, k.name AS kel, r.rw, r.rt
        FROM resident_records r JOIN persons p ON p.id = r.person_id JOIN regions k ON k.id = r.kelurahan_id
        WHERE ${where} ORDER BY k.name, p.full_name, r.id`);
      return rows.map((r) => ({
        kind: 'warga',
        id: r.id,
        fullName: r.full_name,
        nikMasked: maskId16(r.nik_last4),
        kelurahanName: r.kel,
        rw: r.rw,
        rt: r.rt,
      }));
    }
    const byVariation = cell.measure === 'kk_variasi';
    const having =
      cell.measure === 'kk_miskin' ? sql`HAVING bool_or(r.is_family_head AND r.is_poor)` : sql``;
    const rows = await this.rows<{
      family_id: string;
      kk_last4: string;
      head: string | null;
      members: string;
      mask: number | null;
    }>(sql`
      SELECT r.family_id, f.kk_last4, max(p.full_name) FILTER (WHERE r.is_family_head) AS head, count(*) AS members,
        ${byVariation ? sql`r.hazard_mask` : sql`NULL::smallint`} AS mask
      FROM resident_records r JOIN persons p ON p.id = r.person_id JOIN families f ON f.id = r.family_id
      WHERE ${where}
      GROUP BY r.family_id, f.kk_last4 ${byVariation ? sql`, r.hazard_mask` : sql``}
      ${having}
      ORDER BY f.kk_last4, r.family_id`);
    return rows.map((r) => ({
      kind: 'keluarga',
      familyId: r.family_id,
      kkMasked: maskId16(r.kk_last4)!,
      headName: r.head,
      members: Number(r.members),
      variation: r.mask === null ? null : variationLabel(Number(r.mask)),
    }));
  }
}
