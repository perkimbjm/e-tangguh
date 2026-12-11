import { describe, expect, it } from 'vitest';
import { parsePoint, samePoint, toPointValue } from './home-location';

describe('home-location', () => {
  it('EWKT untuk ditulis', () => {
    expect(toPointValue({ lat: -3.3194, lon: 114.5908 })).toBe('SRID=4326;POINT(114.5908 -3.3194)');
  });

  it('membaca EWKB heksadesimal (little dan big endian)', () => {
    const le = Buffer.alloc(25);
    le[0] = 1;
    le.writeUInt32LE(0x20000001, 1);
    le.writeUInt32LE(4326, 5);
    le.writeDoubleLE(114.5908, 9);
    le.writeDoubleLE(-3.3194, 17);
    expect(parsePoint(le.toString('hex'))).toEqual({ lat: -3.3194, lon: 114.5908 });
    const be = Buffer.alloc(21);
    be[0] = 0;
    be.writeUInt32BE(1, 1);
    be.writeDoubleBE(114.5, 5);
    be.writeDoubleBE(-3.3, 13);
    expect(parsePoint(be.toString('hex'))).toEqual({ lat: -3.3, lon: 114.5 });
  });

  it('nilai kosong, bukan heksadesimal, atau bukan Point → null', () => {
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint('POINT(1 2)')).toBeNull();
    const poly = Buffer.alloc(25);
    poly[0] = 1;
    poly.writeUInt32LE(3, 1);
    expect(parsePoint(poly.toString('hex'))).toBeNull();
  });

  it('samePoint dengan toleransi', () => {
    expect(samePoint({ lat: -3.3, lon: 114.5 }, { lat: -3.30000001, lon: 114.5 })).toBe(true);
    expect(samePoint({ lat: -3.3, lon: 114.5 }, null)).toBe(false);
    expect(samePoint(null, null)).toBe(true);
  });
});
