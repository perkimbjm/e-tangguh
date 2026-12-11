import { z } from 'zod';
import { type RowError, rowError } from './error-codes';
import type { CellValue } from './normalize';

/** Titik koordinat rumah (derajat desimal, WGS 84 / EPSG:4326). */
export interface HomeLocation {
  lat: number;
  lon: number;
}

/**
 * Batas "Kota Banjarmasin dan sekitarnya" untuk menolak koordinat yang jelas salah (mis. lintang
 * dan bujur tertukar, tanda minus hilang). Sengaja longgar (±0,2-0,3° dari batas kota) agar warga
 * di tepi kota tidak tertolak; PERLU dikonfirmasi BPBD bila wilayah layanan berbeda.
 */
export const SERVICE_AREA_BBOX = { minLat: -3.6, maxLat: -3.0, minLon: 114.3, maxLon: 114.9 } as const;

export function inServiceArea(p: HomeLocation): boolean {
  const b = SERVICE_AREA_BBOX;
  return p.lat >= b.minLat && p.lat <= b.maxLat && p.lon >= b.minLon && p.lon <= b.maxLon;
}

/**
 * Kunci khusus pada baris mentah (RawRow): nomor kolom lembar kerja tempat kepala `LINTANG` dan
 * `BUJUR` ditemukan. Nilai selnya disimpan pada kunci nomor kolom tersebut. Kunci negatif tidak
 * pernah bertabrakan dengan nomor kolom formulir.
 */
export const LAT_COLUMN_KEY = -1;
export const LON_COLUMN_KEY = -2;

/** Kepala kolom tambahan opsional pada Form 5.A.1 (contracts/import.md). */
export const COORDINATE_HEADERS = { lat: 'LINTANG', lon: 'BUJUR' } as const;

/** Angka derajat desimal dari sel: angka, atau teks dengan titik/koma desimal. */
export function parseDegree(v: CellValue): number | null | 'bad' {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 'bad';
  const s = String(v).trim();
  if (s === '') return null;
  if (!/^[+-]?\d{1,3}([.,]\d+)?$/.test(s)) return 'bad';
  return Number(s.replace(',', '.'));
}

/**
 * Membaca dan memvalidasi koordinat pada baris mentah. Kedua kolom kosong = tidak ada titik.
 * Hanya satu yang terisi, bukan angka, atau di luar wilayah layanan → `KOORDINAT_TIDAK_SAH`.
 */
export function readRowCoordinates(raw: Record<number, CellValue>): { value: HomeLocation | null; errors: RowError[] } {
  const latCol = raw[LAT_COLUMN_KEY];
  const lonCol = raw[LON_COLUMN_KEY];
  if (typeof latCol !== 'number' && typeof lonCol !== 'number') return { value: null, errors: [] };
  const lat = typeof latCol === 'number' ? parseDegree(raw[latCol] ?? null) : null;
  const lon = typeof lonCol === 'number' ? parseDegree(raw[lonCol] ?? null) : null;
  const col = typeof latCol === 'number' ? latCol : (lonCol as number);
  if (lat === null && lon === null) return { value: null, errors: [] };
  if (lat === null || lon === null) {
    return { value: null, errors: [rowError(col, 'KOORDINAT_TIDAK_SAH', 'Isi LINTANG dan BUJUR keduanya, atau kosongkan keduanya')] };
  }
  if (lat === 'bad' || lon === 'bad') {
    return { value: null, errors: [rowError(col, 'KOORDINAT_TIDAK_SAH', 'LINTANG/BUJUR harus angka derajat desimal, mis. -3.3194 dan 114.5908')] };
  }
  const value = { lat, lon };
  if (!inServiceArea(value)) {
    return { value: null, errors: [rowError(col, 'KOORDINAT_TIDAK_SAH', 'Titik di luar wilayah Kota Banjarmasin dan sekitarnya (periksa tanda minus atau urutan lintang/bujur)')] };
  }
  return { value, errors: [] };
}

/** Membuang kolom koordinat dari baris mentah (mis. unggahan pendata yang tidak berhak mengisinya). */
export function stripRowCoordinates<T extends Record<number, CellValue>>(raw: T): T {
  const out = { ...raw };
  for (const key of [LAT_COLUMN_KEY, LON_COLUMN_KEY]) {
    const col = out[key];
    if (typeof col === 'number') delete out[col];
    delete out[key];
  }
  return out;
}

/** Isian titik koordinat lewat API (layar rincian warga). */
export const homeLocationSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
  })
  .strict()
  .refine(inServiceArea, { message: 'Titik di luar wilayah Kota Banjarmasin dan sekitarnya' });
