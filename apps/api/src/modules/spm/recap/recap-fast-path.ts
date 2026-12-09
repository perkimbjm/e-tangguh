import type { CellDefinition } from '@etangguh/shared';
import { type SQL, sql } from 'drizzle-orm';
import { residentBase } from './recap-query.builder';

const FAST_KEYS = new Set(['kelurahanId', 'kecamatanId', 'hazardMask']);
const FAST_MEASURES = new Set(['jiwa', 'kk', 'kk_variasi']);
const ALL = '*';
const ANY_MASK = -1;

/**
 * Sel warga yang predikatnya hanya wilayah (kelurahan/kecamatan/seluruh) dan variasi kerawanan
 * persis (Form 5.A.3). Sel lain memakai jalur umum `FILTER` per sel.
 */
export function isFastCell(c: CellDefinition): boolean {
  if (c.source !== 'resident' || !FAST_MEASURES.has(c.measure)) return false;
  const keys = Object.entries(c.predicate)
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k);
  return (
    keys.every((k) => FAST_KEYS.has(k)) && !(c.predicate.kelurahanId && c.predicate.kecamatanId)
  );
}

/**
 * Satu pindai untuk banyak sel: tiap baris warga dipetakan ke kunci wilayah {kelurahan, kecamatan,
 * seluruh} × kunci variasi {mask persis, semua}, lalu digabung (equi-join) dengan daftar sel dan
 * dikelompokkan per sel. Hasilnya identik dengan `predicateSql` (kecamatan = `regions.parent_id`),
 * sehingga penelusuran baris tetap sama dengan nilai sel. Mengganti ±7 pindai penuh dengan ratusan
 * `count(DISTINCT … ) FILTER` yang tidak memenuhi target ≤ 5 detik pada 200.000 warga (T123).
 * Agregasi dilakukan per (wilayah, variasi) terlebih dahulu (hash aggregate, tanpa pengurutan),
 * baru digabung ke daftar sel.
 */
export function fastAggregateSql(
  fiscalYearId: string,
  scope: string | null,
  cells: CellDefinition[],
): SQL {
  const values = sql.join(
    cells.map((c, i) => {
      const geo = c.predicate.kelurahanId ?? c.predicate.kecamatanId ?? ALL;
      const mask = c.predicate.hazardMask ?? ANY_MASK;
      return sql`(${i}::int, ${geo}::text, ${mask}::int, ${c.measure}::text)`;
    }),
    sql`, `,
  );
  return sql`
    WITH c(i, geo, mask, measure) AS (VALUES ${values}),
    r AS (
      SELECT r.family_id, r.hazard_mask, r.kelurahan_id::text AS kel, k.parent_id::text AS kec
      FROM resident_records r JOIN regions k ON k.id = r.kelurahan_id
      WHERE ${residentBase(fiscalYearId, scope)}),
    x AS (
      SELECT r.family_id, r.hazard_mask, g.geo, m.mask
      FROM r
      CROSS JOIN LATERAL (VALUES (r.kel), (r.kec), (${ALL}::text)) g(geo)
      CROSS JOIN LATERAL (VALUES (r.hazard_mask::int), (${ANY_MASK}::int)) m(mask)
      WHERE g.geo IS NOT NULL),
    jiwa AS (SELECT geo, mask, count(*) AS n FROM x GROUP BY geo, mask),
    -- Pasangan unik (keluarga, variasi) per kunci; warga tanpa KK tidak dihitung sebagai KK,
    -- sama seperti count(DISTINCT …) yang mengabaikan NULL.
    fv AS (SELECT geo, mask, family_id FROM x WHERE family_id IS NOT NULL GROUP BY geo, mask, family_id, hazard_mask),
    kkv AS (SELECT geo, mask, count(*) AS n FROM fv GROUP BY geo, mask),
    kk AS (SELECT geo, mask, count(*) AS n FROM (SELECT DISTINCT geo, mask, family_id FROM fv) d GROUP BY geo, mask)
    SELECT c.i,
      CASE c.measure WHEN 'jiwa' THEN jiwa.n WHEN 'kk' THEN kk.n ELSE kkv.n END AS n
    FROM c
    LEFT JOIN jiwa ON jiwa.geo = c.geo AND jiwa.mask = c.mask
    LEFT JOIN kk ON kk.geo = c.geo AND kk.mask = c.mask
    LEFT JOIN kkv ON kkv.geo = c.geo AND kkv.mask = c.mask`;
}
