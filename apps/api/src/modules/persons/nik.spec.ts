import { describe, expect, it } from 'vitest';
import { maskId16, normalizeId16 } from './nik';

describe('normalizeId16', () => {
  it('menerima 16 digit dengan pemisah', () => {
    expect(normalizeId16('6371 0101-0190.0001')).toBe('6371010101900001');
  });
  it('menolak panjang salah dan huruf', () => {
    expect(normalizeId16('637101010190000')).toBeNull();
    expect(normalizeId16('63710101019000012')).toBeNull();
    expect(normalizeId16('63710101019000A1')).toBeNull();
  });
});

describe('maskId16', () => {
  it('menyamarkan', () => {
    expect(maskId16('0001')).toBe('************0001');
    expect(maskId16(null)).toBeNull();
  });
});
