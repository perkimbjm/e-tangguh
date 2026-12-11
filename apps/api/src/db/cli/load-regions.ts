/**
 * Memuat batas wilayah resmi kecamatan/kelurahan dari GeoJSON (T130).
 *
 *   pnpm --filter @etangguh/api db:load-regions --file /path/batas.geojson \
 *     [--level kelurahan] [--code-prop KODE] [--name-prop NAMA] [--parent-prop KODE_KEC] \
 *     [--level-prop JENJANG] [--dry-run]
 *
 * Di produksi (berkas dipasang read-only ke kontainer):
 *   docker compose ... run --rm -v /path/batas.geojson:/tmp/batas.geojson:ro api \
 *     node dist/db/cli/load-regions.js --file /tmp/batas.geojson --level kelurahan
 *
 * Upsert berdasarkan `regions.code`: nama, jenjang, induk, dan geometri (MultiPolygon, SRID 4326;
 * geometri tidak sah diperbaiki dengan ST_MakeValid). Di akhir dilaporkan kelurahan tanpa geometri.
 * Berkas sumber TIDAK disimpan di repositori kecuali lisensinya mengizinkan.
 */
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { createDb, createPool, type Database } from '../client';
import { DEFAULT_PROPS, type ParseResult, type PropertyMap, type RegionLevel, parseRegionGeoJson } from './region-geojson';

export interface LoadReport {
  inserted: number;
  updated: number;
  skipped: ParseResult['skipped'];
  missingParent: string[];
  withoutGeometry: { code: string; name: string }[];
}

export async function loadRegions(db: Database, parsed: ParseResult, dryRun = false): Promise<LoadReport> {
  const report: LoadReport = { inserted: 0, updated: 0, skipped: [...parsed.skipped], missingParent: [], withoutGeometry: [] };
  const run = async (tx: Database) => {
    for (const f of parsed.features) {
      let parentId: string | null = null;
      if (f.parentCode) {
        const res = await tx.execute<{ id: string }>(
          sql`SELECT id FROM regions WHERE code = ${f.parentCode} AND level = 'kecamatan'`,
        );
        parentId = res.rows[0]?.id ?? null;
        if (!parentId) {
          report.missingParent.push(f.code);
          continue;
        }
      }
      const res = await tx.execute<{ inserted: boolean }>(sql`
        INSERT INTO regions (code, name, level, parent_id, geom)
        VALUES (${f.code}, ${f.name}, ${f.level}, ${parentId},
          ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(f.geometry)}), 4326)), 3)))
        ON CONFLICT (code) DO UPDATE SET
          name = EXCLUDED.name, level = EXCLUDED.level, parent_id = EXCLUDED.parent_id,
          geom = EXCLUDED.geom, updated_at = now()
        RETURNING (xmax = 0) AS inserted`);
      if (res.rows[0]?.inserted) report.inserted++;
      else report.updated++;
    }
    const missing = await tx.execute<{ code: string; name: string }>(
      sql`SELECT code, name FROM regions WHERE level = 'kelurahan' AND geom IS NULL ORDER BY name`,
    );
    report.withoutGeometry = missing.rows;
    if (dryRun) throw new DryRun();
  };
  try {
    await db.transaction((tx) => run(tx as unknown as Database));
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }
  return report;
}

class DryRun extends Error {}

function arg(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(argv: string[]): Promise<void> {
  const file = arg(argv, 'file');
  if (!file) throw new Error('Pakai: db:load-regions --file <berkas.geojson> [--level kecamatan|kelurahan] [--dry-run]');
  const level = arg(argv, 'level') as RegionLevel | undefined;
  if (level && level !== 'kecamatan' && level !== 'kelurahan') throw new Error('--level harus kecamatan atau kelurahan');
  const props: PropertyMap = {
    code: arg(argv, 'code-prop') ?? DEFAULT_PROPS.code,
    name: arg(argv, 'name-prop') ?? DEFAULT_PROPS.name,
    parent: arg(argv, 'parent-prop') ?? DEFAULT_PROPS.parent,
    level: arg(argv, 'level-prop') ?? DEFAULT_PROPS.level,
  };
  const parsed = parseRegionGeoJson(JSON.parse(readFileSync(file, 'utf8')), props, level);
  const pool = createPool(process.env.DATABASE_URL ?? '');
  try {
    const dryRun = argv.includes('--dry-run');
    const r = await loadRegions(createDb(pool), parsed, dryRun);
    console.log(`${dryRun ? '[uji kering, tidak disimpan] ' : ''}Ditambah ${r.inserted}, diperbarui ${r.updated}`);
    for (const s of r.skipped) console.log(`Dilewati fitur #${s.index}: ${s.reason}`);
    for (const c of r.missingParent) console.log(`Dilewati ${c}: kecamatan induk belum ada (muat berkas kecamatan dulu)`);
    if (r.withoutGeometry.length) {
      console.log(`Kelurahan tanpa geometri (${r.withoutGeometry.length}):`);
      for (const k of r.withoutGeometry) console.log(`  - ${k.code} ${k.name}`);
    } else {
      console.log('Semua kelurahan sudah memiliki geometri');
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error('Muat wilayah gagal:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
