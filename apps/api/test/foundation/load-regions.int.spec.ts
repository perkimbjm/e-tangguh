import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, type Database } from '../../src/db/client';
import { loadRegions } from '../../src/db/cli/load-regions';
import { parseRegionGeoJson } from '../../src/db/cli/region-geojson';
import { setTestEnv, testPool } from '../helpers/app';

const square = (x: number, y: number) => [[[x, y], [x + 0.01, y], [x + 0.01, y + 0.01], [x, y + 0.01], [x, y]]];
// Simpul "dasi kupu-kupu" (tidak sah) untuk menguji ST_MakeValid.
const bowtie = [[[114.6, -3.3], [114.61, -3.29], [114.61, -3.3], [114.6, -3.29], [114.6, -3.3]]];

describe('db:load-regions dengan GeoJSON sintetis (T130)', () => {
  let pool: Pool;
  let db: Database;
  const geo = (features: unknown[]) => parseRegionGeoJson({ type: 'FeatureCollection', features });
  const f = (p: Record<string, unknown>, coordinates: unknown = square(114.55, -3.32)) => ({
    type: 'Feature',
    properties: p,
    geometry: { type: 'Polygon', coordinates },
  });

  beforeAll(() => {
    setTestEnv();
    pool = testPool();
    db = createDb(pool);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('upsert kecamatan/kelurahan berikut geometri MultiPolygon 4326 dan melaporkan yang tanpa geometri', async () => {
    await pool.query(
      `INSERT INTO regions (code, name, level, parent_id)
       SELECT 'GEO-UJI-01-09', 'Kelurahan Tanpa Batas Rekaan', 'kelurahan', NULL`,
    );
    const r = await loadRegions(
      db,
      geo([
        f({ code: 'GEO-UJI-01-01', name: 'Kelurahan Batas Rekaan', level: 'kelurahan', parent_code: 'GEO-UJI-01' }),
        f({ code: 'GEO-UJI-01', name: 'Kecamatan Batas Rekaan', level: 'kecamatan' }),
        f({ code: 'GEO-UJI-01-02', name: 'Kelurahan Kupu Rekaan', level: 'kelurahan', parent_code: 'GEO-UJI-01' }, bowtie),
        f({ code: 'GEO-UJI-99-01', name: 'Yatim', level: 'kelurahan', parent_code: 'GEO-UJI-99' }),
      ]),
    );
    expect(r).toMatchObject({ inserted: 3, updated: 0, missingParent: ['GEO-UJI-99-01'] });
    expect(r.withoutGeometry.map((k) => k.code)).toContain('GEO-UJI-01-09');

    const { rows } = await pool.query(
      `SELECT k.code, p.code parent, GeometryType(k.geom) t, ST_SRID(k.geom) srid, ST_IsValid(k.geom) valid
       FROM regions k LEFT JOIN regions p ON p.id = k.parent_id WHERE k.code LIKE 'GEO-UJI-01%' AND k.geom IS NOT NULL ORDER BY k.code`,
    );
    expect(rows).toEqual([
      { code: 'GEO-UJI-01', parent: null, t: 'MULTIPOLYGON', srid: 4326, valid: true },
      { code: 'GEO-UJI-01-01', parent: 'GEO-UJI-01', t: 'MULTIPOLYGON', srid: 4326, valid: true },
      { code: 'GEO-UJI-01-02', parent: 'GEO-UJI-01', t: 'MULTIPOLYGON', srid: 4326, valid: true },
    ]);

    const again = await loadRegions(db, geo([f({ code: 'GEO-UJI-01', name: 'Kecamatan Batas Rekaan Baru', level: 'kecamatan' })]));
    expect(again).toMatchObject({ inserted: 0, updated: 1 });
    const { rows: n } = await pool.query(`SELECT name FROM regions WHERE code = 'GEO-UJI-01'`);
    expect(n[0].name).toBe('Kecamatan Batas Rekaan Baru');
  });

  it('uji kering tidak menyimpan apa pun', async () => {
    const r = await loadRegions(db, geo([f({ code: 'GEO-UJI-02', name: 'Kering', level: 'kecamatan' })]), true);
    expect(r.inserted).toBe(1);
    const { rows } = await pool.query(`SELECT 1 FROM regions WHERE code = 'GEO-UJI-02'`);
    expect(rows).toHaveLength(0);
  });
});
