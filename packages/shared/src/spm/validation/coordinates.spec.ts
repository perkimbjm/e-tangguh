import { describe, expect, it } from 'vitest';
import {
  LAT_COLUMN_KEY,
  LON_COLUMN_KEY,
  homeLocationSchema,
  inServiceArea,
  parseDegree,
  readRowCoordinates,
  stripRowCoordinates,
} from './coordinates';

describe('parseDegree', () => {
  it('menerima angka dan teks bertitik/berkoma desimal', () => {
    expect(parseDegree(-3.3194)).toBe(-3.3194);
    expect(parseDegree('-3,3194')).toBe(-3.3194);
    expect(parseDegree(' 114.5908 ')).toBe(114.5908);
  });
  it('kosong = null; teks lain = bad', () => {
    expect(parseDegree(null)).toBeNull();
    expect(parseDegree('')).toBeNull();
    expect(parseDegree('3°19\'S')).toBe('bad');
    expect(parseDegree('-3.31, 114.59')).toBe('bad');
  });
});

describe('wilayah layanan', () => {
  it('pusat Kota Banjarmasin di dalam, Jakarta dan titik tertukar di luar', () => {
    expect(inServiceArea({ lat: -3.3194, lon: 114.5908 })).toBe(true);
    expect(inServiceArea({ lat: -6.2, lon: 106.8 })).toBe(false);
    expect(inServiceArea({ lat: 114.59, lon: -3.31 })).toBe(false);
    expect(inServiceArea({ lat: 3.3194, lon: 114.5908 })).toBe(false);
  });
});

describe('readRowCoordinates', () => {
  const row = (lat: string | number | null, lon: string | number | null): Record<number, string | number | null> => ({
    [LAT_COLUMN_KEY]: 15,
    [LON_COLUMN_KEY]: 16,
    15: lat,
    16: lon,
  });
  it('tanpa kolom tambahan → tanpa titik, tanpa galat', () => {
    expect(readRowCoordinates({ 2: 'x' })).toEqual({ value: null, errors: [] });
  });
  it('titik sah', () => {
    expect(readRowCoordinates(row('-3.31', '114.59'))).toEqual({ value: { lat: -3.31, lon: 114.59 }, errors: [] });
  });
  it('galat memuat nomor kolom LINTANG dan tidak memuat nilai sel', () => {
    const r = readRowCoordinates(row('-3.31x', '114.59'));
    expect(r.errors).toEqual([expect.objectContaining({ code: 'KOORDINAT_TIDAK_SAH', column: 15 })]);
    expect(JSON.stringify(r.errors)).not.toContain('-3.31x');
  });
  it('stripRowCoordinates membuang kolom dan penandanya', () => {
    expect(stripRowCoordinates({ 2: 'x', ...row('-3.31', '114.59') })).toEqual({ 2: 'x' });
  });
});

describe('homeLocationSchema', () => {
  it('menerima titik di wilayah layanan dan menolak properti lain', () => {
    expect(homeLocationSchema.safeParse({ lat: -3.32, lon: 114.6 }).success).toBe(true);
    expect(homeLocationSchema.safeParse({ lat: -3.32, lon: 114.6, alt: 1 }).success).toBe(false);
    expect(homeLocationSchema.safeParse({ lat: -6.2, lon: 106.8 }).success).toBe(false);
  });
});
