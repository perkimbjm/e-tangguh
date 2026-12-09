import { describe, expect, it } from 'vitest';
import { HAZARDS, MAX_HAZARD_MASK, fromMask, toMask, variationLabel } from './hazards';

describe('hazards', () => {
  it('memiliki sepuluh jenis dengan bit unik 0-9', () => {
    expect(HAZARDS).toHaveLength(10);
    expect(new Set(HAZARDS.map((h) => h.bit))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    expect(MAX_HAZARD_MASK).toBe(1023);
  });

  it('toMask dan fromMask saling balik', () => {
    const mask = toMask(['banjir', 'angin_topan']);
    expect(mask).toBe((1 << 2) | (1 << 6));
    expect(fromMask(mask)).toEqual(['banjir', 'angin_topan']);
  });

  it('fromMask mengurutkan menurut urutan formulir, bukan urutan masukan', () => {
    expect(fromMask(toMask(['epidemi', 'gempa']))).toEqual(['gempa', 'epidemi']);
  });

  it('toMask mengabaikan duplikat', () => {
    expect(toMask(['banjir', 'banjir'])).toBe(4);
  });

  it('menolak kode tidak dikenal dan mask di luar rentang', () => {
    expect(() => toMask(['meteor'])).toThrow(/tidak dikenal/);
    expect(() => fromMask(-1)).toThrow();
    expect(() => fromMask(1024)).toThrow();
    expect(() => fromMask(1.5)).toThrow();
  });

  it('variationLabel', () => {
    expect(variationLabel(0)).toBe('-');
    expect(variationLabel(toMask(['banjir', 'karhutla']))).toBe(
      'Banjir, Kebakaran hutan dan lahan',
    );
  });
});
