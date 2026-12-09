import type { RegionDto, RegionLevel, RegionMatch } from '@etangguh/shared';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, type SQL, sql } from 'drizzle-orm';
import { DbService } from '../../db/db.module';
import { regions } from '../../db/schema';

const columns = {
  id: regions.id,
  code: regions.code,
  name: regions.name,
  level: regions.level,
  parentId: regions.parentId,
};

/** Normalisasi nama wilayah sebelum dibandingkan: huruf kecil, tanpa awalan "kel."/"kec.". */
export function normalizeRegionName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^\s*(kelurahan|kecamatan|kel\.?|kec\.?|desa)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

@Injectable()
export class RegionsRepository {
  constructor(private readonly dbs: DbService) {}

  list(filter: { level?: RegionLevel; parentId?: string }): Promise<RegionDto[]> {
    const conds: SQL[] = [];
    if (filter.level) conds.push(eq(regions.level, filter.level));
    if (filter.parentId) conds.push(eq(regions.parentId, filter.parentId));
    return this.dbs.db
      .select(columns)
      .from(regions)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(asc(regions.name));
  }

  async findById(id: string): Promise<RegionDto | null> {
    const [row] = await this.dbs.db.select(columns).from(regions).where(eq(regions.id, id)).limit(1);
    return row ?? null;
  }

  /**
   * Kandidat wilayah berdasarkan kemiripan trigram (`similarity()` pg_trgm), skor 0-1 menurun.
   * Kebijakan ambang (≥ 0,9 otomatis; 0,5-0,9 pilihan) diterapkan pemanggil (impor US1).
   */
  async matchByName(name: string, level: RegionLevel, limit = 5): Promise<RegionMatch[]> {
    const q = normalizeRegionName(name);
    if (!q) return [];
    const score = sql<number>`similarity(lower(${regions.name}), ${q})`;
    const rows = await this.dbs.db
      .select({ ...columns, score })
      .from(regions)
      .where(and(eq(regions.level, level), sql`similarity(lower(${regions.name}), ${q}) > 0.2`))
      .orderBy(sql`${score} DESC`, asc(regions.name))
      .limit(limit);
    return rows.map((r) => ({ ...r, score: Number(r.score) }));
  }
}
