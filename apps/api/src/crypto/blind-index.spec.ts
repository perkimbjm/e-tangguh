import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { BlindIndex } from './blind-index';

describe('BlindIndex', () => {
  const bi = new BlindIndex(randomBytes(32));

  it('deterministik untuk nilai yang sama', () => {
    expect(bi.hash('nik', '6371010101900001').equals(bi.hash('nik', '6371010101900001'))).toBe(true);
  });

  it('menormalisasi spasi, titik, tanda hubung', () => {
    expect(bi.hash('nik', '6371 0101-0190.0001').equals(bi.hash('nik', '6371010101900001'))).toBe(
      true,
    );
  });

  it('memisahkan domain', () => {
    expect(bi.hash('nik', '1234567890123456').equals(bi.hash('kk', '1234567890123456'))).toBe(false);
  });

  it('kunci berbeda menghasilkan hash berbeda', () => {
    const other = new BlindIndex(randomBytes(32));
    expect(bi.hash('nik', '1').equals(other.hash('nik', '1'))).toBe(false);
  });

  it('panjang 32 byte dan tidak memuat nilai asli', () => {
    const h = bi.hash('nik', '6371010101900001');
    expect(h.length).toBe(32);
    expect(h.toString('hex')).not.toContain('6371010101900001');
  });

  it('menolak kunci pendek dan nilai kosong', () => {
    expect(() => new BlindIndex(Buffer.alloc(8))).toThrow();
    expect(() => bi.hash('nik', ' - ')).toThrow();
  });
});
