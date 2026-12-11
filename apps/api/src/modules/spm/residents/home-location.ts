import type { HomeLocation } from '@etangguh/shared';

/** Nilai kolom geography(Point,4326) dalam EWKT (diterima langsung oleh PostgreSQL/PostGIS). */
export function toPointValue(p: HomeLocation): string {
  return `SRID=4326;POINT(${p.lon} ${p.lat})`;
}

/**
 * Membaca titik dari nilai kolom yang dikembalikan driver pg (EWKB heksadesimal, mis.
 * `0101000020E6100000…`). Hanya tipe Point; nilai lain dianggap tidak ada.
 */
export function parsePoint(v: string | null | undefined): HomeLocation | null {
  if (!v || !/^[0-9a-fA-F]+$/.test(v) || v.length < 42) return null;
  const b = Buffer.from(v, 'hex');
  const le = b[0] === 1;
  const type = le ? b.readUInt32LE(1) : b.readUInt32BE(1);
  if ((type & 0xff) !== 1) return null;
  const offset = type & 0x20000000 ? 9 : 5;
  if (b.length < offset + 16) return null;
  const lon = le ? b.readDoubleLE(offset) : b.readDoubleBE(offset);
  const lat = le ? b.readDoubleLE(offset + 8) : b.readDoubleBE(offset + 8);
  return { lat, lon };
}

/** Dua titik dianggap sama bila selisihnya < 1e-7 derajat (~1 cm). */
export function samePoint(a: HomeLocation | null, b: HomeLocation | null): boolean {
  if (!a || !b) return a === b;
  return Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
}
