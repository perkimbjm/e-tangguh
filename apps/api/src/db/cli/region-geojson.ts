/**
 * Pembaca GeoJSON batas wilayah (T130), terpisah dari akses basis data agar dapat diuji murni.
 * Hanya Polygon/MultiPolygon berkoordinat derajat WGS84 (EPSG:4326) yang diterima; berkas
 * berproyeksi meter (mis. UTM 50S) harus diubah dulu, mis. `ogr2ogr -t_srs EPSG:4326`.
 */

export type RegionLevel = 'kecamatan' | 'kelurahan';

export interface PropertyMap {
  code: string;
  name: string;
  /** Kode kecamatan induk; wajib untuk kelurahan. */
  parent: string;
  /** Nama properti jenjang; diabaikan bila `level` ditetapkan untuk seluruh berkas. */
  level: string;
}

export const DEFAULT_PROPS: PropertyMap = { code: 'code', name: 'name', parent: 'parent_code', level: 'level' };

export interface RegionFeature {
  code: string;
  name: string;
  level: RegionLevel;
  parentCode: string | null;
  /** Geometri GeoJSON MultiPolygon (Polygon dibungkus). */
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] };
}

export interface ParseResult {
  features: RegionFeature[];
  skipped: { index: number; reason: string }[];
}

type Json = Record<string, unknown>;

function text(v: unknown): string | null {
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/\s+/g, ' ');
  return t.length ? t : null;
}

function normalizeLevel(v: unknown): RegionLevel | null {
  const t = text(v)?.toLowerCase();
  if (t === 'kecamatan' || t === 'kec') return 'kecamatan';
  if (t === 'kelurahan' || t === 'kel' || t === 'desa') return 'kelurahan';
  return null;
}

function inDegrees(coords: unknown): boolean {
  if (!Array.isArray(coords)) return false;
  if (typeof coords[0] === 'number') {
    const [x, y] = coords as number[];
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x!) <= 180 && Math.abs(y!) <= 90;
  }
  return coords.length > 0 && coords.every(inDegrees);
}

function toMulti(g: unknown): RegionFeature['geometry'] | string {
  if (!g || typeof g !== 'object') return 'tanpa geometri';
  const { type, coordinates } = g as Json;
  if (type !== 'Polygon' && type !== 'MultiPolygon') return `tipe geometri ${String(type)} tidak didukung`;
  if (!inDegrees(coordinates)) return 'koordinat bukan derajat WGS84 (EPSG:4326)';
  const multi = type === 'Polygon' ? [coordinates as number[][][]] : (coordinates as number[][][][]);
  return { type: 'MultiPolygon', coordinates: multi };
}

export function parseRegionGeoJson(input: unknown, props: PropertyMap = DEFAULT_PROPS, level?: RegionLevel): ParseResult {
  const fc = input as Json | null;
  if (!fc || fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    throw new Error('Berkas bukan GeoJSON FeatureCollection');
  }
  const crs = ((fc.crs as Json | undefined)?.properties as Json | undefined)?.name;
  if (typeof crs === 'string' && !/(4326|CRS84)/i.test(crs)) {
    throw new Error(`Sistem koordinat ${crs} tidak didukung; ubah ke EPSG:4326 terlebih dahulu`);
  }
  const out: ParseResult = { features: [], skipped: [] };
  const seen = new Set<string>();
  (fc.features as Json[]).forEach((f, index) => {
    const p = (f?.properties ?? {}) as Json;
    const code = text(p[props.code]);
    const name = text(p[props.name]);
    const lvl = level ?? normalizeLevel(p[props.level]);
    const parentCode = text(p[props.parent]);
    const geometry = toMulti(f?.geometry);
    const reason = !code
      ? `properti ${props.code} kosong`
      : !name
        ? `properti ${props.name} kosong`
        : !lvl
          ? 'jenjang wilayah tidak dikenali (kecamatan/kelurahan)'
          : lvl === 'kelurahan' && !parentCode
            ? `kelurahan tanpa ${props.parent}`
            : seen.has(code)
              ? `kode ${code} ganda`
              : typeof geometry === 'string'
                ? geometry
                : null;
    if (reason) {
      out.skipped.push({ index, reason });
      return;
    }
    seen.add(code!);
    out.features.push({
      code: code!,
      name: name!,
      level: lvl!,
      parentCode: lvl === 'kelurahan' ? parentCode : null,
      geometry: geometry as RegionFeature['geometry'],
    });
  });
  // Kecamatan lebih dulu agar induk kelurahan sudah ada.
  out.features.sort((a, b) => (a.level === b.level ? 0 : a.level === 'kecamatan' ? -1 : 1));
  return out;
}
