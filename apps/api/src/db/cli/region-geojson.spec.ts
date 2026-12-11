import { describe, expect, it } from 'vitest';
import { parseRegionGeoJson } from './region-geojson';

const square = (x: number, y: number) => [[[x, y], [x + 0.01, y], [x + 0.01, y + 0.01], [x, y + 0.01], [x, y]]];
const fc = (features: unknown[], extra: Record<string, unknown> = {}) => ({ type: 'FeatureCollection', features, ...extra });
const feat = (properties: Record<string, unknown>, geometry: unknown = { type: 'Polygon', coordinates: square(114.5, -3.3) }) => ({
  type: 'Feature',
  properties,
  geometry,
});

describe('parseRegionGeoJson (data sintetis)', () => {
  it('membungkus Polygon menjadi MultiPolygon dan menaruh kecamatan lebih dulu', () => {
    const r = parseRegionGeoJson(
      fc([
        feat({ code: 'SIN-01-01', name: ' Kelurahan  Rekaan ', level: 'kelurahan', parent_code: 'SIN-01' }),
        feat({ code: 'SIN-01', name: 'Kecamatan Rekaan', level: 'Kecamatan' }),
      ]),
    );
    expect(r.skipped).toEqual([]);
    expect(r.features.map((f) => f.code)).toEqual(['SIN-01', 'SIN-01-01']);
    expect(r.features[1]).toMatchObject({ name: 'Kelurahan Rekaan', parentCode: 'SIN-01' });
    expect(r.features[1]!.geometry.type).toBe('MultiPolygon');
    expect(r.features[1]!.geometry.coordinates).toHaveLength(1);
  });

  it('memakai nama properti khusus dan jenjang tetap', () => {
    const r = parseRegionGeoJson(
      fc([feat({ KODE: 6371011001, NAMA: 'Rekaan', KODE_KEC: 637101 })]),
      { code: 'KODE', name: 'NAMA', parent: 'KODE_KEC', level: 'x' },
      'kelurahan',
    );
    expect(r.features[0]).toMatchObject({ code: '6371011001', parentCode: '637101', level: 'kelurahan' });
  });

  it('melewati fitur bermasalah dengan alasan yang jelas', () => {
    const r = parseRegionGeoJson(
      fc([
        feat({ name: 'Tanpa kode', level: 'kecamatan' }),
        feat({ code: 'A', name: 'Kel tanpa induk', level: 'kelurahan' }),
        feat({ code: 'B', name: 'Titik', level: 'kecamatan' }, { type: 'Point', coordinates: [114.5, -3.3] }),
        feat({ code: 'C', name: 'UTM', level: 'kecamatan' }, { type: 'Polygon', coordinates: square(230000, 9630000) }),
        feat({ code: 'D', name: 'Satu', level: 'kecamatan' }),
        feat({ code: 'D', name: 'Ganda', level: 'kecamatan' }),
        feat({ code: 'E', name: 'Jenjang?', level: 'provinsi' }),
      ]),
    );
    expect(r.features.map((f) => f.code)).toEqual(['D']);
    expect(r.skipped.map((s) => s.reason)).toEqual([
      'properti code kosong',
      'kelurahan tanpa parent_code',
      'tipe geometri Point tidak didukung',
      'koordinat bukan derajat WGS84 (EPSG:4326)',
      'kode D ganda',
      'jenjang wilayah tidak dikenali (kecamatan/kelurahan)',
    ]);
  });

  it('menolak berkas yang bukan FeatureCollection atau ber-CRS lain', () => {
    expect(() => parseRegionGeoJson({ type: 'Feature' })).toThrow('FeatureCollection');
    expect(() =>
      parseRegionGeoJson(fc([], { crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::32750' } } })),
    ).toThrow('32750');
  });
});
